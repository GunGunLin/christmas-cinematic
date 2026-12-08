# 离线渲染和检查

## 建立可用管线

模板使用 Node.js 20.19+、npm、硬件 WebGPU Chrome 和支持 `libx264` 与 AAC 的 FFmpeg。使用本机 Chrome，`CHROME` 可覆盖路径，`FFMPEG` 可覆盖 FFmpeg 路径。网页入口由 localhost 服务提供，浏览器开发环境用 `npm start` 或 `./start.sh`。相机、照片和手势仅在本地互动模式需要。

```sh
npm run render -- --theme=classic --portrait --preview
npm run render -- --theme=classic --width=960 --probe
npm run render -- --theme=classic --portrait --stills=4.04,8.25,12.22,19.6
```

- `--preview` 默认 960×540、60 FPS。正式输出默认 3840×2160、60 FPS、20 秒。加 `--portrait` 后预览 540×960，成片 1080×1920，并由 `Classic_Christmas_Mobile.html` 使用原生视频播放。手机竖屏成片以 JPEG 逐帧投递 FFmpeg，避免浏览器实时 H.264 编码丢帧。单次试验可以用 `--from=10.2 --to=12.5`、`--out=...`，或用 `--stills-only` 仅导出图像。
- Chrome 环境以实际的 `WebGPUBackend` 为准。在母版前用目标画幅短跑，核查硬件能力与取帧。浏览器编码受限时可用 `--jpeg` 管道，绘制仍采用 WebGPU。环境不能产出目标分辨率时，注明实测规格和原因。
- 用开场、礼盒凝成、微距、文字、星云和片尾关键帧确认画面，再抽看完整低分辨率预览。

## 保持独立、确定的逐帧取样

`src/film.js` 的 `readFrame(t)` 从独立 WebGPU RenderTarget 取像，动画由固定随机种子与 `t = from + i/fps` 决定。显式调用 `renderer.inspector.nodeFrame.update()` 驱动 Three.js 的 TSL 后期与反射通道。浏览器自身的动画时钟可能在一批取样中复用旧的后期结果。取像从显存映射，按 256 字节约束对齐行，再构造 `VideoFrame` 或编码 JPEG。读取正在交换的显示 Canvas 曾产生整帧绿块。FFmpeg 编码成功后再将临时文件改名为交付路径。

`scripts/render.mjs` 校验中间 H.264 的帧序和帧数，FFmpeg 再按固定时间戳编码为 H.264 High、AAC 48kHz 和 faststart MP4。

## 验片与排错

```sh
python3 scripts/check.py Classic_Christmas_Cinematic_4K.mp4 --fps 60 \
  --camera-probe renders/classic-camera-probe.json --heatmap renders/Classic_Christmas_Blink_Map.png
ffmpeg -hide_banner -loglevel error -xerror -i Classic_Christmas_Cinematic_4K.mp4 -map 0:v -map 0:a -f null -
```

检查脚本依赖 NumPy 和 Pillow，且支持 `--ffmpeg`。核对媒体分辨率、帧率、片长、视频与音频编码。20 秒 × 60 FPS 对应 1,200 帧。重复帧或整帧纯色需要排查取帧，摄像机角度变化、粒子移动和微小闪光会触发部分亮度提示，结合真实片段和关键帧判断。相机探针可核对两次推拉变焦的焦平面幅宽，以及微距段是否留在树体外缘。

配乐的生成脚本输出 60 Hz FFT 包络与事件时点。重新安排重拍时，用 WAV 的强起音和成片画面核对实际落点，注意小节拍点和实际起音峰值的差别。网页用播放时钟驱动，离线按同一时间轴取样和混音。
