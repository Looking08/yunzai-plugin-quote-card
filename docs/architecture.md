# 名言卡片开发说明

插件由 ALemonJS 宿主加载，使用宿主的消息事件、配置和日志。

## 从源码安装

在已安装 ALemonJS 2.x 的宿主项目根目录运行以下命令，然后重启宿主。开发使用 `master`，预构建版本在 `release`，`main` 是 Yunzai 版。

```sh
git clone -b master --depth=1 https://github.com/Looking08/yunzai-plugin-quote-card.git ./packages/alemonjs-quote-card
(cd ./packages/alemonjs-quote-card && npm install && npm run build)
npm install ./packages/alemonjs-quote-card
npx alemonc add apps alemonjs-quote-card
```

[HTTP 接口和 Expose 调用示例](integration.md)

## 入口与边界

| 入口 | 职责 | 复用的逻辑 |
| --- | --- | --- |
| src/index.ts | 注册 responseRouter、koaRouter 和宿主支持的 Expose | app/lifecycle.ts |
| src/router.ts | 匹配五组群聊和私聊指令，动态加载 response 下的处理器 | infrastructure/platform 解析引用与头像 |
| src/api-router.ts | 提供管理台及设置、背景、预览接口 | app/config.ts 和 features |
| src/services/expose | 注册 quote-card 的九个动作，兼容旧版动作格式 | authorization.ts 校验调用身份及写权限 |

名言、帮助、相册及操作回执的模板放在 src/img/views，公共布局和矢量图标放在 src/img/components，配色与字体在 src/img/theme，原创插画在 src/assets/backgrounds。各功能在 features 中调用统一的 jsxp 生图服务。处理器负责身份、提示和发送。聊天列表按主人权限决定是否显示编辑提示，Expose 列表不显示编辑提示。新增入口时应复用相应的服务函数。

## 图片与按钮

聊天回复通过 src/services/message/cardReply.ts 发送。QQ 使用同一个 Format 发送图片、可选的状态文字和按钮组，按钮数据是可直接发送的指令。帮助和列表同时接受群聊、私聊及交互事件。增删背景只接受消息事件，并在处理器里检查主人权限。普通消息按 replyId 回复，交互事件按 eventId 回复。继续添加的提示必须收到唯一成功回执，未确认时不消费图片。取消操作无需主人权限，只能取消自己的等待。继续添加只在同一平台、机器人、会话和主人身份下接收一次图片，支持取消。名言重试使用一次性标识，等待和重试均在 60 秒后失效，卸载时立即清理。

相册图片只展示素材与编号，数量和页码在消息正文中展示。添加预览取自已成功保存的图片，预览失败仍反馈写入结果。删除和空相册直接回复文本。生图失败时显示文字和按钮。仅当回执明确表明组合消息未投递且属于不支持的组合或媒体额度问题时，才尝试把图片与文字指令一起发送。超时、未知、混合回执及带投递凭据的回执不重发。OneBot 保留普通图片和文字回复。

运行 `npm run view` 可预览 jsxp.config.tsx 中的 /quote、/help、/backgrounds 和 /result 四个模板。原生按钮由聊天平台展示，不画进图片。test/delivery.test.mjs 使用开发依赖中的 QQ 适配器和本地模拟上传、投递接口，检查实际请求体。

## jsxp 生图

名言、帮助、相册、回执、背景缩略图和上传预览全部经 src/services/renderer/index.ts 调用 jsxp 的 Picture.screenshotPrepared。组件编译、浏览器选择和截图由 jsxp 管理。备用浏览器可通过 JSXP_EXECUTABLE_PATH 指定。image-size 读取尺寸，wasm-vips 在独立线程校验完整图片。

插件按需创建独立的 Picture 实例。JSXP 1.5.1 默认使用 Shotium 输出 WebP，失败时可依次尝试 Playwright 和 Puppeteer。截图目标为 body。支持 CSS calc-size 的浏览器将画布高度向上取整到整数像素，保留末行。JSXP 管理引擎空闲释放，插件不重复提交同一张图。

- 插件独立的 Picture 实例统一调度素材准备与截图。最多同时执行 2 个任务，另有 20 个等待名额，等待上限 15 秒。出队后共用 30 秒，素材准备最多 10 秒，页面加载上限 15 秒。队列满时保留文字和按钮，已经保存的背景照常返回编号。
- JSXP 按已知画布或批量素材估算值分配 2400 万像素的并发预算，排队字节预算为 64 MiB。名言请求按正文、署名和素材地址的字节数估算。下载后才能确定的头像和背景尺寸由 RenderFiles 累计，画布与输入图片合计超过 1200 万像素的任务之间串行。这些估算不能限制整个进程的 RSS。
- 引擎冷却、回退、单次恢复探测与回收均由 JSXP 管理。单页错误不会导致整个插件停止出图。重载等待也在 JSXP 调度范围内。
- 聊天、管理接口和 Expose 使用请求入口处的生命周期信号。卸载时取消旧下载和排队请求，清理会话，阻止旧任务继续提交截图、写入或发送消息。已经提交给平台的操作无法撤销。执行队列最多等待 3 秒排空，随后最多等待 2 秒关闭浏览器。重新加载后，新任务需等待前一次卸载结束。

名言素材在队列中下载、校验并按任务创建临时文件快照，JSXP 通过本地路径读取。JSXP 只解析资源属性和样式中的路径，正文和署名里的 url() 按原文显示。相册通过文件身份和纳秒时间戳区分版本，对同一版本合并并发缩略图请求。替换、删除和缩略图发布共用槽位锁，发布前复核原图版本并原子改名。整页无可用预览时，聊天回复保留页码、编号和重试按钮。

批量上传依次保存，成功的图片按顺序暂存并一次截图。预览取前 12 张以内，累计最多 40 MiB 和 6400 万像素。达到任一上限后仍处理后续上传并回报所有保存结果。临时文件在任务结束时清理。

## 资源和数据

运行 npm run build 将 TypeScript 编译到 lib，并把 frontend/index.html 和 src/assets/ 下的独立素材 复制到 lib/assets。管理页使用相对接口地址，可沿用宿主原挂载前缀。背景仍在宿主工作目录的 data/quote-card/backgrounds，缩略图在其 .thumbs 子目录，设置仍在 data/quote-card/settings.json。无需迁移数据。

## 本地验收

使用 Node.js 22.15 或更新的 22.x 版本，安装依赖后运行以下命令。

```sh
npm run typecheck
npm test
```

测试使用 jsxp 实际出图，包含并发请求、队列排空、背景替换和长文布局。QQ 适配器使用本地模拟回执，真实平台消息仍需宿主联调。

运行 `npm run test:stress` 验证 100 张混合截图（分 10 批提交）、20 轮卸载重载、创建页面失败和浏览器断开恢复，并强制双请求降级对照长图、帮助、相册和上传预览的尺寸及分区像素。支持 ps 的环境每 500 毫秒采样测试进程树和 Chrome 子进程 RSS。采样可能漏掉瞬时峰值，共享页可能重复计数。
