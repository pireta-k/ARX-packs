const fs = require('fs');
const path = require('path');
const readline = require('readline');

const RECIPES_DIR = path.join(__dirname, 'recipes');
const TARGET_FORMAT_VERSION = '1.20.30';

// Рекурсивный поиск всех .json файлов
function getJsonFiles(dir) {
  let results = [];
  if (!fs.existsSync(dir)) return results;

  const list = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of list) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(getJsonFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      results.push(fullPath);
    }
  }
  return results;
}

// Извлечение уникальных предметов из тела рецепта
function extractItems(recipeBody) {
  const itemsMap = new Map();

  const addItem = (entry) => {
    if (!entry) return;
    if (Array.isArray(entry)) {
      entry.forEach(addItem);
      return;
    }
    if (typeof entry === 'object' && entry.item) {
      const unlockObj = { item: entry.item };
      if (entry.data !== undefined) {
        unlockObj.data = entry.data;
      }
      const key = `${unlockObj.item}|${unlockObj.data ?? ''}`;
      if (!itemsMap.has(key)) {
        itemsMap.set(key, unlockObj);
      }
    }
  };

  // Shaped рецепты
  if (recipeBody.key && typeof recipeBody.key === 'object') {
    Object.values(recipeBody.key).forEach(addItem);
  }
  // Shapeless / brewing рецепты
  if (recipeBody.ingredients) {
    addItem(recipeBody.ingredients);
  }
  // Печь / камнерез / коптильня
  if (recipeBody.input) {
    addItem(recipeBody.input);
  }

  return Array.from(itemsMap.values());
}

// Проверка, нужно ли поднять format_version
function shouldUpdateVersion(versionStr) {
  if (!versionStr) return true;
  const parts = String(versionStr).split('.').map(Number);
  const target =;
  for (let i = 0; i < 3; i++) {
    const v = parts[i] || 0;
    if (v < target[i]) return true;
    if (v > target[i]) return false;
  }
  return false;
}

async function main() {
  const files = getJsonFiles(RECIPES_DIR);
  if (files.length === 0) {
    console.log(`JSON-файлы не найдены в папке: ${RECIPES_DIR}`);
    return;
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const ask = (question) => new Promise((resolve) => rl.question(question, resolve));

  console.log(`Найдено файлов: ${files.length}\n`);

  for (let i = 0; i < files.length; i++) {
    const filePath = files[i];
    const relPath = path.relative(__dirname, filePath);

    let data;
    try {
      // Убираем однострочные/многострочные комментарии на случай JSONC в Bedrock
      const raw = fs.readFileSync(filePath, 'utf8').replace(/\/\/.*$/gm, '');
      data = JSON.parse(raw);
    } catch (err) {
      console.log(`[${i + 1}/${files.length}] Ошибка парсинга ${relPath}: ${err.message} — пропущен.\n`);
      continue;
    }

    const recipeTypeKey = Object.keys(data).find((k) => k.startsWith('minecraft:recipe_'));
    if (!recipeTypeKey) {
      console.log(`[${i + 1}/${files.length}] ${relPath} — не найден объект рецепта, пропущен.\n`);
      continue;
    }

    const recipeBody = data[recipeTypeKey];
    const pool = extractItems(recipeBody);

    console.log(`========================================`);
    console.log(`[${i + 1}/${files.length}] Файл: ${relPath}`);
    console.log(`ID: ${recipeBody.description?.identifier || 'без id'}`);
    if (recipeBody.unlock) {
      console.log(`Текущий unlock: ${JSON.stringify(recipeBody.unlock)}`);
    }

    if (pool.length === 0) {
      console.log(`Предметы в рецепте не найдены — пропущен.\n`);
      continue;
    }

    console.log(`\nВыберите предмет для unlock:`);
    console.log(`  0 - Скипнуть`);
    pool.forEach((itemObj, idx) => {
      const dataLabel = itemObj.data !== undefined ? ` (data: ${itemObj.data})` : '';
      console.log(`  ${idx + 1} - ${itemObj.item}${dataLabel}`);
    });

    let choice = -1;
    while (true) {
      const answer = await ask(`\nВаш выбор (0-${pool.length}): `);
      const num = Number(answer.trim());
      if (Number.isInteger(num) && num >= 0 && num <= pool.length) {
        choice = num;
        break;
      }
      console.log(`Введите число от 0 до ${pool.length}.`);
    }

    if (choice === 0) {
      console.log(`-> Пропущено.\n`);
      continue;
    }

    const selectedUnlock = pool[choice - 1];

    if (shouldUpdateVersion(data.format_version)) {
      data.format_version = TARGET_FORMAT_VERSION;
    }

    recipeBody.unlock = [selectedUnlock];

    fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
    console.log(`-> Сохранено! unlock: ${JSON.stringify(recipeBody.unlock)}\n`);
  }

  rl.close();
  console.log('Готово!');
}

main();
