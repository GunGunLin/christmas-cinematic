![Christmas Cinematic，粉金横屏和经典竖屏封面](preview/cover.webp)

# Christmas Cinematic

一个可复用的 Codex Skill，用 Three.js WebGPU 制作圣诞树动画。枝叶、缎带、玻璃挂饰和礼盒都由程序生成。镜头在长焦贺卡、礼盒逐件凝成、微距和立体星云之间连续过渡。

<p><img src="preview/motion.gif" width="288" alt="经典竖屏动画节选，依次展示礼盒成形、树上挂饰、星云与片尾"></p>

[观看完整 20 秒竖屏预览（MP4）](preview/classic-portrait.mp4) · [阅读 Skill](SKILL.md)

## 用 Codex 调用

把本仓库的 `SKILL.md`、`agents`、`assets`、`references` 和 `scripts` 放入 `~/.codex/skills/christmas-cinematic/`，然后可在 Codex 中这样调用。

> 用 $christmas-cinematic 做一版经典绿红金圣诞树，让星尘变成螺旋星云，导出手机可播放的竖屏 MP4。

## 运行模板

需要 Node.js 20.19+、npm、支持 WebGPU 的 Chrome 和带有 H.264/AAC 编码器的 FFmpeg。

```sh
python3 scripts/scaffold.py ../christmas-demo
cd ../christmas-demo
npm ci
npm start
```

本地网页提供粉金与经典两种配色。模板还带有播放、照片上传和可选的摄像头手势。

## 逐帧导出

```sh
npm run render -- --theme=classic --portrait --preview
npm run render -- --theme=classic --portrait --stills=4.04,8.25,12.22,19.6
npm run render -- --theme=pink
```

竖屏成片为 1080×1920、60 FPS 的 H.264/AAC MP4。横屏默认 3840×2160、60 FPS。两版的原创配乐和频谱分析已放在模板内。

[美术与时间轴](references/directing.md) · [离线渲染与验片](references/rendering.md)
