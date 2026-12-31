# 名言卡片接口

## HTTP 管理接口

独立插件的请求路径以 `/apps/alemonjs-quote-card/api/quote-card` 开头。主应用直接加载时改用 `/app/api/quote-card`。管理页和接口均未内置鉴权，请限制访问。

除管理页和图片文件外，响应为 `{code, message, data}`。请检查业务码 `code`，部分失败响应的 HTTP 状态仍为 200。

| 方法 | 相对路径 | 用途与请求体 |
| --- | --- | --- |
| GET | `/admin` | 打开管理页 |
| GET | `/settings` | 读取设置 |
| POST | `/settings` | 更新设置 `{width, height, quality, listPublic}` |
| GET | `/backgrounds` | 列出已用编号 |
| POST | `/backgrounds` | 上传图片 `{slot, dataUrl}` |
| POST | `/backgrounds/url` | 下载并保存图片 `{slot, url}` |
| GET | `/backgrounds/:slot` | 读取图片文件 |
| DELETE | `/backgrounds/:slot` | 删除图片 |
| POST | `/preview` | 使用随机背景生成预览，支持 `{text, senderName, qq}` |

## Expose 动作

同一宿主内的插件可通过 `quote-card` 协议调用以下动作。

| 动作 | 类型 | 入参 | 产出 |
| --- | --- | --- | --- |
| `get_help` | read | — | 指令清单（纯文本，给 AI 当索引用） |
| `render_card` | read | `text`（必填）、`author`、`qq`、`avatarUrl`、`bgColor`、`background` | JPEG data URL |
| `render_help` | read | — | 帮助图 JPEG data URL |
| `render_gallery` | read | — | 背景总览图 JPEG data URL |
| `list_backgrounds` | read | — | 槽位号 / 体积 / 格式 / 480px 缩略图 |
| `get_settings` | read | — | `{width, height, quality, listPublic}` |
| `set_settings` | **write** | 同上，任意子集 | 写入后的完整设置 |
| `add_background` | **write** | `image`（data URL 或 http 地址）、`slot` | 保存到的槽位 |
| `delete_background` | **write** | `slot` | 删掉的槽位 |

所有动作统一返回：

```ts
{ status: 'success' | 'error', text: string, image: string, data: string }
```

有图时，`image` 为 JPEG data URL。`data` 非空时用 `JSON.parse` 解析。业务失败时检查 `status` 和 `text`。参数或权限错误可能由框架返回，也可能在直接调用时抛出。

### 调用示例

```ts
// 支持 call 的宿主：带超时 + 结构化错误
import { Expose } from 'alemonjs'
const r = await Expose.create().call(
  'quote-card',
  'my-plugin',                       // 你的插件名（写进 callerApp）
  'render_card',
  { text: '人生如逆旅，我亦是行人', author: '苏轼' },
  { timeoutMs: 20000 }
)
if (!r.ok) throw new Error('调用失败')
if (r.data.status === 'error') throw new Error(r.data.text)
console.log(r.data.image.slice(0, 32))
```

仅支持 `invoke` 的宿主可使用以下写法。

```ts
import { Expose } from 'alemonjs'
const [provider] = Expose.create().list('quote-card')
const out = await provider.invoke('render_card', { text: '人生如逆旅', author: '苏轼' })
```

`Expose.create().schema()` 能直接拿到全部协议与动作（含 `inputSchema` / `outputSchema`），
AI 侧据此做工具发现。

### 配置（`alemon.config.yaml` 顶层）

```yaml
quote-card:
  expose:
    enabled: true                  # 总开关，默认 true
    allowed_callers: []            # 允许的调用方插件名；留空 = 不限
    require_master_for_write: true # 写操作仅限机器人主人，默认 true
```

写操作的「主人」身份取自**当前正在处理的消息事件**（`IsMaster`），
所以调用链必须发生在某条聊天消息的处理过程中；定时任务里直接改设置会被拒绝。
`allowed_callers` 非空时，无插件身份（没写 `callerApp`）的调用一律拒绝。

### 背景列表访问

`render_gallery` 和 `list_backgrounds` 同时遵守 Expose 授权与 `listPublic`。关闭公开或配置损坏时，只有框架当前消息事件中的主人可查看，无消息上下文的调用也会被拒绝。设置使用串行增量合并和原子替换。首次启动尚无设置文件时，列表默认公开。
