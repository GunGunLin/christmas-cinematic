# Pink Christmas / Classic Christmas

用 Three.js WebGPU 渲染的实时三维网页和 20 秒一镜到底动画。两版共享建模、镜头和粒子系统，使用各自的配色与配乐时点。

## 网页

需要 Node.js 20.19+、npm 和可用硬件 WebGPU 的 Chrome。

```sh
npm ci
npm start
```

[粉金版](http://127.0.0.1:4173/) · [经典版](http://127.0.0.1:4173/?theme=classic)

电影模式支持播放、暂停和定位。经典版的金色粒子随推拉变焦展开成螺旋星云。互动模式支持拖动、照片和音乐上传。需要摄像头手势时运行 `npm run setup:hands`，下载经校验的官方 MediaPipe 模型后从页面启用。

## 导出

需要 Chrome 和 FFmpeg（含 `libx264`、AAC）。可用 `CHROME` 和 `FFMPEG` 环境变量指定可执行文件。默认输出 3840×2160、60 FPS、20 秒的 H.264 High 和 AAC。

```sh
npm run render -- --theme=classic --preview
npm run render -- --theme=classic --stills=4.04,8.25,12.22,19.6
```

`--theme=pink` 导出粉金版。`--width`、`--height`、`--fps`、`--from`、`--to` 和 `--out` 可覆盖输出参数。`--probe` 导出相机数据。使用 Python、NumPy 和 Pillow 运行 `scripts/check.py` 可以检查解码、亮度变化及重复帧。两套原创配乐和频谱数据已附在 `assets/`，可用 `python3 scripts/score.py --theme classic` 或 `--theme pink` 重新生成。

## 手机竖屏

```sh
npm run render -- --theme=classic --portrait --preview
npm run render -- --theme=classic --portrait --stills=12.22,19.6
```

竖屏成片为 1080×1920、60 FPS 的 H.264 + AAC MP4。通过同一个本地服务访问 [原生视频播放器](http://127.0.0.1:4173/Classic_Christmas_Mobile.html)。
