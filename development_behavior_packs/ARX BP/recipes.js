const fs = require('fs');
const path = require('path');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const ask = (q) => new Promise(resolve => rl.question(q, resolve));

// Рекурсивный обход папки
function walkDir(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDir(full));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      results.push(full);
    }
  }
  return results;
}

// Собираем только ингредиенты из recipe.key (без result)
function collectIngredients(keyObj, items = new Set()) {
  if (!keyObj || typeof keyObj !== 'object') return items;
  for (const value of Object.values(keyObj)) {
    if (value && typeof value === 'object') {
      if (typeof value.item === 'string') items.add(value.item);
    }
  }
  return items;
}

async function main() {
  const recipesDir = path.join(process.cwd(), 'recipes');
  if (!fs.existsSync(recipesDir)) {
    console.log('Папка recipes не найдена в текущей директории');
    rl.close();
    return;
  }

  const files = walkDir(recipesDir);
  console.log(`Найдено JSON-файлов: ${files.length}\n`);

  for (const file of files) {
    let data;
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      console.log(`[!] Не удалось прочитать ${file}: ${e.message}`);
      console.clear();
      continue;
    }

    const recipeKey = Object.keys(data).find(k => k.startsWith('minecraft:recipe_'));
    if (!recipeKey) {
      console.log(`[!] Ключ рецепта не найден в ${file}, пропускаю`);
      console.clear();
      continue;
    }

    if (recipeKey !== 'minecraft:recipe_shaped') {
      console.log(`[~] ${path.relative(process.cwd(), file)} — тип "${recipeKey}", пропускаю`);
      console.clear();
      continue;
    }

    const recipe = data[recipeKey];
    const formatVersion = data.format_version || 'не указана';
    const recipeId = recipe?.description?.identifier || 'неизвестно';
    const resultItem = recipe?.result?.item || 'неизвестно';
    const oldTags = Array.isArray(recipe?.tags) ? recipe.tags : (recipe?.tags ?? 'нет');

    const items = [...collectIngredients(recipe.key)].sort();
    if (items.length === 0) {
      console.log(`\n[${path.relative(process.cwd(), file)}] Ингредиентов не найдено, пропускаю`);
      console.clear();
      continue;
    }

    console.log(`\n[${path.relative(process.cwd(), file)}]`);
    console.log(`  Format: ${formatVersion}`);
    console.log(`  ID:     ${recipeId}`);
    console.log(`  Result: ${resultItem}`);
    console.log(`  Tags:   ${JSON.stringify(oldTags)}`);
    console.log('  Ингредиенты:');
    items.forEach((it, i) => console.log(`    ${i + 1}. ${it}`));
    console.log('    0. Пропустить файл');

    const answer = await ask('  Выбери номер предмета для unlock: ');
    const num = parseInt(answer.trim(), 10);

    if (isNaN(num) || num === 0) {
      console.log('  → Пропущено');
      console.clear();
      continue;
    }
    if (num < 1 || num > items.length) {
      console.log('  → Неверный номер, пропускаю');
      console.clear();
      continue;
    }

    const chosen = items[num - 1];

    data.format_version = '1.20.30';
    recipe.tags = ['crafting_table'];
    recipe.unlock = [{ item: chosen }];

    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
    console.log(`  ✓ Обновлено. unlock: ${chosen}, tags: ["crafting_table"]`);
    console.clear();
  }

  rl.close();
  console.log('Готово, блядь!');
}

main().catch(e => {
  console.error(e);
  rl.close();
});