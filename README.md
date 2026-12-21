# Bram and the Warming Crystals / 布拉姆与暖晶

Meshy #SomeonesSanta Wish #9「Thaw the frozen city」参赛游戏（Madse 的愿望）。

小矮人布拉姆收集暖晶碎片，安放到冰封路灯上逐区解冻地下城，释放冰里的节日宝藏，最后回中央大暖晶点亮全城。180 秒节日钟声倒计时。

## 操作
- 桌面：WASD / 方向键移动，E 互动
- 手机：虚拟摇杆 + E 按钮

## 运行
静态托管整个目录即可（自包含，无 CDN 依赖）：

```sh
python3 -m http.server 8000
# 打开 http://localhost:8000
```

参数：`?autostart=1` 直接开始；`?lowfx=1` 低特效（关阴影、像素比 1）。

## 结构
- `index.html` / `css/style.css` / `js/game.js` — 游戏本体（Three.js）
- `models/` — 六个 Meshy 生成模型（布拉姆/木杖/暖晶簇/冰封宝藏/奶油杯/路灯，减面压缩版）
- `vendor/` — Three.js 0.180 + GLTFLoader + MeshoptDecoder（本地副本）
- `DESIGN.md` — 风格与玩法规格
