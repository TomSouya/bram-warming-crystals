# Bram and the Warming Crystals / 布拉姆与暖晶

Meshy #SomeonesSanta Wish #9「Thaw the frozen city」参赛游戏（Madse 的愿望）。

小矮人布拉姆带着暖晶深入冰封地下城，一个街区一个街区地点亮路灯、破解新的冰封机关，最终回到中央水晶树敲响节日钟声。六个关卡，每关一个新机制。

## 玩法

- 六关按环形地图顺序解锁，当前关街区开放，其余街区被冰墙封住。
- 捡起暖晶碎片 → 走到目标节点按 E / 互动键安放 → 街区解冻。每关目标不同：
  1. **First Light 第一盏灯** — 教学：移动、拾取、安放。
  2. **The Frozen Bridge 冰封之桥** — 先解冻桥头插槽，过河点亮路灯；宝箱是三星条件。
  3. **Frost Wisps 冰灵巡逻** — 引入寒气值；冰灵会追逐、撞掉碎片，绕开它们把暖晶带回。
  4. **Two Flames 双生火焰** — 路灯 + 火盆双节点，两枚暖晶分放两端；周期性寒风会推动玩家。
  5. **Cocoa Escort 护送可可** — 点亮路灯后抱起可可杯（移速降低、不能拾取碎片），送到中央祭坛；被冰灵撞到会掉落。
  6. **The Crystal Tree 水晶树** — 点亮最后一盏路灯，回中央记住四根枝干水晶的亮起音序并按顺序复现；终局钟声、烟花与全城亮灯。
- 每关独立计时、独立三星（通关 / 限时内 / 特殊条件），超时只重试本关。
- 总星数 18；最终评级 S（≥16）/ A（≥12）/ B（≥8）/ C。
- 存档（`localStorage` 键 `bram-level-save-v1`）保存已解锁关卡、每关最佳星数、宝藏图鉴；开始画面可选关、看图鉴。

## 操作

- 桌面：WASD / 方向键移动，E 或空格互动，Enter 进入关卡。
- 手机：左下虚拟摇杆 + 右下 E 按钮；触控区 ≥ 56px。
- 界面英文为主、中文小字副标题。

## 运行

静态托管整个目录即可（自包含，无构建步骤、无 CDN）：

```sh
python3 -m http.server 8000
# 打开 http://localhost:8000
```

URL 参数：

- `?autostart=1` — 直接开始（跳过开始画面，进入当前进度关卡）。
- `?level=N` — 直达第 N 关（N = 1–6，自动解锁该关用于测试/评审）。
- `?lowfx=1` — 低特效（关阴影、像素比 1）。
- `?tune=1` — 木杖位置调整面板（保留作者手动调定的 `STAFF_TUNE`）。

## 结构

- `index.html` / `css/style.css` / `js/game.js` — 游戏本体（Three.js 0.180，本地依赖）。
- `models/` — 六个 Meshy 生成模型（布拉姆/木杖/暖晶簇/冰封宝藏/奶油杯/路灯，减面压缩版）。
- `vendor/` — Three.js + GLTFLoader + MeshoptDecoder 本地副本。
- `docs/LEVEL_DESIGN.md` — 六关玩法规格与验收标准。
- `DESIGN.md` — 风格与视觉规格。

冰墙、地下河与桥、火盆、祭坛、枝干水晶、冰灵、粒子等全部代码生成；不修改 `vendor/` 与 `models/`，运行时不新增/切换 PointLight（新元素使用 Emissive + Sprite 光晕），保证点灯不触发着色器重编译卡顿。

## 调试钩子

浏览器控制台可用 `window.__game`：

- `__game.state` / `__game.level` / `__game.save`
- `__game.startLevel(n)`（0–5）、`__game.completeLevel()`
- `__game.teleport(x, z)`、`__game.giveShards(n)`、`__game.interact()`
- `__game.fps`、`__game.anim`、`__game.loadMs()`

## 验收自检

```sh
node --check js/game.js
python3 -m http.server 8000
```

六个关卡均可从选关或顺序通关；冰墙与河道碰撞、冰灵追逐/掉碎片/无敌帧、寒气增减、抱杯掉落/送达、水晶音序、存档与图鉴、桌面与 390×844 手机布局均已本地验证。
