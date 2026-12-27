# Watchdog algorithm for the entire ARX javascript system
# Heartbeat: core.js `watchdog` block writes system.currentTick into the `watchdog`
# score of EVERY online player each tick (only while the JS core is alive).
# This mcfunction runs every tick via tick.json. watchdog_counter climbs by 1 each
# tick for every player; a fresh heartbeat resets it to 0. Reaching 200 (10 s)
# means the JS core is frozen or never started.

# Every player: assume frozen until a heartbeat proves otherwise
execute as @a run scoreboard players add @s watchdog_counter 1

# Heartbeat present and changed since last pass (or first heartbeat: `watchdog_last_pass` missing) -> healthy, reset
execute as @a[scores={watchdog=-2147483648..2147483647}] unless score @s watchdog_last_pass = @s watchdog run scoreboard players set @s watchdog_counter 0

# Remember this tick's heartbeat value
execute as @a[scores={watchdog=-2147483648..2147483647}] run scoreboard players operation @s watchdog_last_pass = @s watchdog

# 200 ticks (10 s) without a fresh heartbeat -> report once per freeze cycle
execute if entity @a[scores={watchdog_counter=200}] run tellraw @a { "rawtext": [ { "text": "[§cCritical§f] Looks like Arx doesn't properly work on your Minecraft version! Download the latest Arx update from the official source (§bgithub.com/pireta-k/ARX-packs§f). If no update is available yet and you are using the latest Minecraft version, message Catherine, the Arx developer, on Discord (§b@pireta§f), and she'll release a fix soon." } ] }

# If player is still playing, remind him again in 2 mins while frozen
execute as @a[scores={watchdog_counter=2400..}] run scoreboard players set @s watchdog_counter 199