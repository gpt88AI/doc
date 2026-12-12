import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const publicDir = path.join(root, 'public')
const siteUrl = (process.env.SITE_URL || 'https://doc.gpt88.cc').replace(/\/$/, '')
const consoleUrl = 'https://gpt88.cc'
const apiBaseUrl = 'https://api.gpt88.cc'
const mediaBaseUrl = 'https://img.gpt88.cc'
const buildDate = new Date().toISOString().slice(0, 10)
const userManualCatalog = JSON.parse(await fs.readFile(path.join(root, 'src/data/user-manual/catalog.json'), 'utf8'))
const importedDocsCatalog = JSON.parse(await fs.readFile(path.join(root, 'src/data/gpt88-library/catalog.json'), 'utf8'))

const docs = [
  {
    title: 'GPT88 教程库：全部迁入的开发与创作教程',
    path: '/docs/guides/gpt88-library',
    description: '浏览 41 篇迁入 GPT88 的开发工具配置、Codex 实战、API 接入、AI 图片与视频创作教程，并区分通用步骤与平台专属配置。',
    section: '教程库',
    priority: '0.9',
  },
  {
    title: 'OpenTu 用户手册',
    path: '/docs/user-manual',
    description: 'GPT88 OpenTu 工作台的 21 篇教程，覆盖 API 配置、画布操作、绘图、AI 创作、素材管理与排障。',
    section: '用户手册 · 重点推荐',
    priority: '0.95',
  },
  {
    title: '产品概览',
    path: '/docs/overview',
    description: 'gpt88.cc 是面向开发者的统一大模型 API 网关，把多家厂商模型聚合为一套 OpenAI 兼容接口，并提供 Kimi K3 等模型。',
    section: '入门',
  },
  {
    title: '快速开始',
    path: '/docs/quickstart',
    description: '5 分钟内完成第一次 gpt88.cc 模型调用，只需替换 base_url 与 API Key。',
    section: '入门',
  },
  {
    title: '认证与计费',
    path: '/docs/auth',
    description: 'API Key、人民币余额、Token 电力计费、用量与配额说明。',
    section: '入门',
  },
  {
    title: 'GPT88 更新日志',
    path: '/docs/changelog',
    description: '持续记录 GPT88 的产品更新、重要修复、图片工作台、模型广场、计费、部署和 API 行为变化。',
    section: '入门',
  },
  {
    title: 'FAQ',
    path: '/docs/faq',
    description: 'gpt88.cc 兼容性、安全、计费、可靠性和排障常见问题。',
    section: '入门',
  },
  {
    title: 'Chat Completions API',
    path: '/docs/api/chat-completions',
    description: 'OpenAI 兼容的 POST /v1/chat/completions 对话补全接口，支持流式、工具调用与多模态内容。',
    section: 'API Reference',
  },
  {
    title: 'Google 图片生成 API',
    path: '/docs/api/images',
    description: '使用 gpt88.cc 的 Google / Gemini 图片生成能力，包含 NanoBanana2 文生图和图生图示例。',
    section: 'API Reference',
  },
  {
    title: 'Grok 视频 API',
    path: '/docs/api/grok-video',
    description: 'Grok 视频生成接口的模型查询、创建任务、轮询状态、参考图参数和常见错误说明。',
    section: 'API Reference',
  },
  {
    title: 'List Models API',
    path: '/docs/api/list-models',
    description: '通过 GET /v1/models 列出当前账号可用模型。',
    section: 'API Reference',
  },
  {
    title: '错误码',
    path: '/docs/api/errors',
    description: 'HTTP 状态码与业务错误码排查说明。',
    section: 'API Reference',
  },
  {
    title: 'cURL SDK 示例',
    path: '/docs/sdk/curl',
    description: '用 cURL 调用 gpt88.cc API，适合快速验证、Shell 脚本和 CI 健康检查。',
    section: 'SDK 与集成',
  },
  {
    title: 'OpenAI SDK 如何接入 GPT88 API',
    path: '/docs/sdk/openai-sdk',
    description: '使用 OpenAI 兼容接口接入 GPT88 API，只需替换 base_url、API Key 和模型名。',
    section: 'SDK 与集成',
  },
  {
    title: 'Python SDK 示例',
    path: '/docs/sdk/python',
    description: 'OpenAI 官方 Python SDK 接入 gpt88.cc 的同步、异步、流式和 function calling 示例。',
    section: 'SDK 与集成',
  },
  {
    title: 'Node.js SDK 示例',
    path: '/docs/sdk/nodejs',
    description: 'OpenAI 官方 Node SDK 接入 gpt88.cc 的同步、流式、function calling 和重试示例。',
    section: 'SDK 与集成',
  },
  {
    title: '集成总览',
    path: '/docs/integrations',
    description: '按聊天应用、开发工具、应用平台分类浏览 gpt88.cc 的所有集成教程。',
    section: '集成指南',
  },
  {
    title: 'ChatBox 集成',
    path: '/docs/integrations/chat/chatbox',
    description: '在 ChatBox 中配置 gpt88.cc 的 OpenAI 兼容接入、模型、线路和常见问题排查。',
    section: '集成指南',
  },
  {
    title: 'Cherry Studio 集成',
    path: '/docs/integrations/chat/cherry-studio',
    description: 'Cherry Studio 接入 gpt88.cc 的多模型工作流、模型切换和配置说明。',
    section: '集成指南',
  },
  {
    title: 'AnythingLLM 集成',
    path: '/docs/integrations/chat/anythingllm',
    description: 'AnythingLLM 接入 gpt88.cc 的知识库问答与聊天配置教程。',
    section: '集成指南',
  },
  {
    title: 'Claude Code 集成',
    path: '/docs/integrations/dev/claude-code',
    description: 'Claude Code 使用 gpt88.cc 时的 OAuth、API Key、插件和路由配置指南。',
    section: '集成指南',
  },
  {
    title: 'Cursor 集成',
    path: '/docs/integrations/dev/cursor',
    description: 'Cursor 编辑器里接入 gpt88.cc 的模型、Base URL 和工作流配置说明。',
    section: '集成指南',
  },
  {
    title: 'Cline 集成',
    path: '/docs/integrations/dev/cline',
    description: 'Cline Agent 接入 gpt88.cc 的配置、模型切换与排障教程。',
    section: '集成指南',
  },
  {
    title: 'Gemini CLI 集成',
    path: '/docs/integrations/dev/gemini-cli',
    description: 'Gemini CLI 通过 gpt88.cc 使用 Gemini 模型和图片接口的教程。',
    section: '集成指南',
  },
  {
    title: 'Codex CLI 集成',
    path: '/docs/integrations/dev/codex-cli',
    description: 'Codex CLI 接入 gpt88.cc 的模型、插件和工具恢复流程。',
    section: '集成指南',
  },
  {
    title: 'CC-Switch 集成',
    path: '/docs/integrations/dev/cc-switch',
    description: 'CC-Switch 的路由、OAuth、API Key 与 Codex 插件切换教程。',
    section: '集成指南',
  },
  {
    title: 'Dify 集成',
    path: '/docs/integrations/platforms/dify',
    description: '把 gpt88.cc 接入 Dify 平台、工作流和知识库应用。',
    section: '集成指南',
  },
  {
    title: '沉浸式翻译集成',
    path: '/docs/integrations/platforms/immersive-translate',
    description: '把 gpt88.cc 接入沉浸式翻译等浏览器扩展。',
    section: '集成指南',
  },
  {
    title: '配置文件导出',
    path: '/docs/guides/config-export',
    description: '把 API Key、模型和线路打包给 Claude Code、Cursor、Python SDK、CC Switch 等工具。',
    section: '指南',
  },
  {
    title: 'AI Builders 每日摘要',
    path: '/docs/guides/ai-builders-digest',
    description: '每天整理 AI 研究者、创始人、产品经理和工程师正在研究、发布与讨论的内容，并保留原始来源链接。',
    section: 'AI Builders',
  },
  {
    title: 'gpt88 AI 中转站',
    path: '/docs/guides/gpt88-ai-proxy',
    description: 'gpt88 AI 中转站是一套面向开发者的 AI API 中转与统一大模型网关，支持 OpenAI 兼容接口、Claude API 中转、Gemini 图片生成、国内直连、海外线路和人民币透明计费。',
    section: '指南',
  },
  {
    title: 'gpt88 产品与文档地图',
    path: '/docs/guides/gpt88-docs-map',
    description: '把 gpt88 的主站、图片工作台、文档站、图片加速域名和主要教程分类整理成一张完整地图，方便新用户快速找到正确入口。',
    section: '指南',
  },
  {
    title: 'gpt88.cc 迁移新站新手教程',
    path: '/docs/guides/gpt88-migration',
    description: '从旧站迁移到 agent.gpt88.cc，完成注册、登录、账户入口核对，并找到 API、模型广场和技术文档。',
    section: '指南',
  },
  {
    title: 'GPT、Claude、Gemini API 价格对比',
    path: '/docs/guides/model-price-comparison',
    description: '用统一口径比较 GPT、Claude、Gemini API 的模型倍率、输入输出成本和实际用量。',
    section: '指南',
  },
  {
    title: '人民币余额与 USD 充值结算',
    path: '/docs/guides/billing-units',
    description: '解释 1:1 人民币余额、USD 充值换算、官方用量、分组倍率和模型实际扣费，帮助中外用户理解平台结算口径。',
    section: '指南',
  },
  {
    title: 'API Key 创建后第一次请求失败怎么办',
    path: '/docs/guides/api-key-first-request-failed',
    description: '按端点、认证头、模型、余额和错误码顺序排查 API Key 创建后的第一次失败。',
    section: '指南',
  },
  {
    title: 'GPT88 API Key 创建与管理',
    path: '/docs/guides/api-key-management',
    description: '在 GPT88 控制台创建、保存、验证、搜索和轮换 API Key，并确认请求已进入使用记录。',
    section: '指南',
    priority: '0.85',
  },
  {
    title: 'gpt88.cc 通用教程',
    path: '/docs/guides/gpt88-tutorial',
    description: 'Claude 与 OpenAI 通用接入、模型选择、线路选择和工具接入教程。',
    section: '指南',
  },
  {
    title: 'Agent 专题',
    path: '/docs/guides/agent',
    description: '从第一次 API 调用开始学习 Agent，覆盖上下文、tools / function calling、执行循环、权限、可观察性、恢复和生产化。',
    section: '指南',
  },
  {
    title: 'Agent 求职：岗位地图与能力模型',
    path: '/docs/guides/agent-job-map',
    description: '从 BOSS 直聘公开可见的 AI Agent 相关 JD 反推岗位类型、能力矩阵、职级要求、关键词含义和作品集准备方法。',
    section: '指南',
  },
  {
    title: 'Agent 求职：基础架构与工作流',
    path: '/docs/guides/agent-foundations',
    description: '系统学习 Agent、LLM、上下文、状态机、ReAct、Plan-and-Execute、Workflow、Memory 和架构选型。',
    section: '指南',
  },
  {
    title: 'Agent 求职：RAG 知识库工程',
    path: '/docs/guides/agent-rag',
    description: '从文档解析、切分、Embedding、向量检索、Hybrid Search、Rerank 到引用、知识更新和 RAG 评测的完整教程。',
    section: '指南',
  },
  {
    title: 'Agent 求职：Tool Calling 与 MCP',
    path: '/docs/guides/agent-tools-mcp',
    description: '掌握工具契约、函数调用、MCP、权限、人工审批、幂等、超时、重试和安全执行。',
    section: '指南',
  },
  {
    title: 'Agent 求职：评测与生产化',
    path: '/docs/guides/agent-production',
    description: '建立 Agent 质量模型、评测集、Trace、可观测性、成本与容量模型，并掌握灰度、回滚和人工接管。',
    section: '指南',
  },
  {
    title: 'Agent 求职：高频面试题与项目实战',
    path: '/docs/guides/agent-interview-project',
    description: '整理 AI Agent 高频面试题、参考回答、企业知识库与多工具项目、现场编码题和 30 天复习路线。',
    section: '指南',
  },
  {
    title: 'Kimi K3 使用教程：Base URL、Claude Code 与 Codex 配置',
    path: '/docs/guides/kimi-k3-guide',
    description: '使用 gpt88.cc 接入 Kimi K3 的完整教程，包含 API 验证、Base URL 选择、Claude Code、Codex CLI 配置和 FailedToOpenSocket 排查。',
    section: '指南',
  },
  {
    title: 'Kimi K3 实战评测与模型对比',
    path: '/docs/guides/kimi-k3-review',
    description: '整理公开基准、7 个真实项目、编程能力、稳定性、成本观察以及与 Claude Fable 5、GPT-5.6 Sol 的第三方对比。',
    section: '指南',
  },
  {
    title: 'Grok 4.6 评测：编码 Agent 与 DeepSeek V4 Pro 对比参考',
    path: '/docs/guides/grok-4-6-review',
    description: '整理公开笔记中的 Grok 4.6、DeepSeek V4 Pro 指标、长程 Agent、成本与模型选型边界。',
    section: '指南',
  },
  {
    title: 'Harness Inspector：让 Agent 交付过程可观察、可检查、可追溯',
    path: '/docs/guides/harness-inspector',
    description: '整理 Better Harness 的 Harness Inspector 如何连接 Agent 意图、Session、文件活动和 Git Commit，并说明 Workbench、Trace、Replay 与 SKILL 沉淀。',
    section: '指南',
  },
  {
    title: '完整接入手册',
    path: '/docs/guides/complete-integration',
    description: '从注册、API Key、Base URL、客户端配置、用量核对到错误排查，一篇教程跑通 gpt88.cc 的完整接入流程。',
    section: '指南',
  },
  {
    title: 'WorkRally Skills 总览',
    path: '/docs/guides/workrally-overview',
    description: '基于 Tencent/workrally 官方 Skill 与参考文档整理，完整说明 WorkRally CLI 的能力边界、安装方式、场景路由和各专项教程入口。',
    section: '指南',
  },
  {
    title: 'WorkRally AI 生成指南',
    path: '/docs/guides/workrally-ai-generation',
    description: '详细说明 WorkRally 的图片生成、视频生成、三种视频驱动模式、画布自动占位、任务轮询和模型动态获取规则。',
    section: '指南',
  },
  {
    title: 'WorkRally 无限画布指南',
    path: '/docs/guides/workrally-canvas-guide',
    description: '详细说明 WorkRally Infinite Canvas 的节点模型、画板规则、build-draft 增量合并与覆盖模式，以及项目和画布的区别。',
    section: '指南',
  },
  {
    title: 'WorkRally 上传与素材管理',
    path: '/docs/guides/workrally-upload-assets',
    description: '详细说明 WorkRally 的 upload、asset、material 三层素材体系，以及上传入库、角色/道具/场景归档和画布用图流程。',
    section: '指南',
  },
  {
    title: 'WorkRally 场次与剧集工作流',
    path: '/docs/guides/workrally-shot-workflow',
    description: '详细说明 WorkRally 的 project、series、shot 结构，以及场次创建、角色识别、模型配置、批量生成、结果查询和多场次工作流。',
    section: '指南',
  },
  {
    title: 'WorkRally 常见坑点与错误排查',
    path: '/docs/guides/workrally-common-pitfalls',
    description: '汇总 WorkRally CLI 最容易出错的 10 类问题，帮助快速判断项目与画布、上传入库、URL、模型、资产树和节点结构问题。',
    section: '指南',
  },
  {
    title: 'GPT88 Agent 图片工作台教程',
    path: '/docs/guides/agent-image-studio',
    description: '使用 agent.gpt88.cc 的 gpt-image-2 图片工作台生成电商主图、场景图、模特图、详情页素材、案例模板和批量图片。',
    section: '指南',
  },
  {
    title: 'AI 工具导航：1,809 个工具与分类索引',
    path: '/docs/guides/ai-tools',
    description: '根据禾维 AI（Hvoy AI）公开 AI 工具集整理的分类导航快照，包含 1,809 个工具、13 个一级分类、子分类、简介和官方入口。',
    section: '指南',
  },
  {
    title: '电商工具专题教程',
    path: '/docs/guides/ecommerce-tools-special',
    description: '整理成一套更详细的电商工具专题教程，覆盖入门、提示词、图生图、模板、素材中心、工具箱、批量工作流、交付检查和计费。',
    section: '指南',
  },
  {
    title: 'GPT-Image-2 生图服务通知与选型指南',
    path: '/docs/guides/gpt-image-2-service-notice',
    description: '详细说明 gpt88.cc 统一图片 API、GPT-Image-2 生图入口、原生 4K 与超分 4K 的区别、价格口径和电商/短剧/广告场景选型建议。',
    section: '指南',
  },
  {
    title: '异步生图支持公告',
    path: '/docs/guides/async-image-generation-notice',
    description: '公告说明 GPT88 异步图片任务的提交、task_id、状态轮询、结果下载、同步与异步选型，以及动态字段和计费边界。',
    section: '指南',
  },
  {
    title: '异步生图 API 详细教程',
    path: '/docs/guides/async-image-generation-guide',
    description: '使用 cURL、Node.js 和 Python 接入异步生图，覆盖任务持久化、状态轮询、结果解码、失败恢复、批量策略和生产验收。',
    section: '指南',
  },
  {
    title: 'agent.gpt88.cc 生图质量与裁剪避坑指南',
    path: '/docs/guides/agent-image-quality-crop-guide',
    description: '分析 agent.gpt88.cc 生图时主体被裁剪、细节变糊、多视图角色设定图质量下降、电商产品边缘丢失和批量生成不稳定的原因，并补充 gpt-image-2 size 参数、构图词和英文提示词优化方案。',
    section: '指南',
  },
  {
    title: 'Codex 插件 OAuth 登录',
    path: '/docs/guides/codex-plugins-oauth',
    description: '使用 gpt88.cc API Key 后 Codex 插件不可用时，切回 ChatGPT OAuth 的完整教程。',
    section: '指南',
  },
  {
    title: 'ChatGPT / Codex 手机号二次验证解决方法',
    path: '/docs/guides/codex-chatgpt-phone-verification',
    description: 'ChatGPT OAuth 或 Codex 登录反复要求手机号二次验证时，使用 Advanced Account Security、passkey 和恢复密钥降低对短信验证码的依赖。',
    section: '指南',
  },
  {
    title: 'ECC Agent 工作流教程',
    path: '/docs/guides/ecc-agent-harness',
    description: '基于 affaan-m/ECC 的详细教程，讲清 ECC 是什么、如何选择插件或手动安装路径、如何避免重复安装，以及如何和 gpt88.cc、Codex、Claude Code 工作流配合。',
    section: '指南',
  },
  {
    title: 'Codex gpt-image-2 Skill 生成图片',
    path: '/docs/guides/codex-gpt-image-2-skill',
    description: '直接使用文本模型生图成本高且不稳定，通过 Codex skill 调用 gpt88.cc 的 gpt-image-2 图片接口生成真实图片文件。',
    section: '指南',
  },
  {
    title: 'Codex 前端设计 Skill',
    path: '/docs/guides/codex-frontend-taste-skill',
    description: '使用 Taste Skill 为 Codex 增强前端设计判断力，改善 AI 生成页面的排版、动效、设计系统、反模板化检查和最终交付质量。',
    section: '指南',
  },
  {
    title: 'Codex + GPT-5.5 实战拆解总览',
    path: '/docs/guides/codex-gpt55-system-overview',
    description: '根据公开视频里可见的操作界面和工作流，还原一套把 Codex 从聊天窗口升级成稳定交付系统的方法。',
    section: '指南',
  },
  {
    title: 'Codex 如何应用于办公和知识工作',
    path: '/docs/guides/codex-knowledge-work',
    description: '根据 Gorden Sun 的文章整理 Codex 在办公和知识场景中的使用方法，覆盖工作空间、五步工作法、五个使用等级、工作流模板、审阅边界和 7 天上手计划。',
    section: '指南',
  },
  {
    title: 'Codex Skills 与上下文工程教程',
    path: '/docs/guides/codex-skills-context-engineering',
    description: '讲清楚 skills、上下文、权限、任务边界和 worklog 如何共同作用，让 Codex 变得更稳定、更可恢复。',
    section: '指南',
  },
  {
    title: 'Codex 插件与研究工作流教程',
    path: '/docs/guides/codex-plugins-research-workflow',
    description: '从研究型任务界面出发，拆解 Codex 如何结合插件、资料搜集和结构化报告，把查资料升级成可复用工作流。',
    section: '指南',
  },
  {
    title: 'Codex 并行任务与自动化工作流教程',
    path: '/docs/guides/codex-parallel-automation-workflow',
    description: '分析 Codex 如何同时推进多个任务，并通过 worklog、自动化和任务拆分保持执行稳定。',
    section: '指南',
  },
  {
    title: '把 Codex 变成项目工厂的交付系统',
    path: '/docs/guides/codex-project-factory-delivery',
    description: '把 skills、研究、并行和自动化收束成完整交付系统，让同一个 Codex 环境持续产出 App、网站、视频、Deck 和课程。',
    section: '指南',
  },
  {
    title: 'Loop Engineering 是什么：Harness 之后的下一步',
    path: '/docs/guides/loop-engineering-harness',
    description: '结合 Smith 铜匠关于 Loop Engineering 的文章主题，解释它和 Prompt Engineering、Harness、Skill、Codex 工作流之间的关系，以及如何在工程实践中落地。',
    section: '指南',
  },
  {
    title: 'Codex 工具恢复教程',
    path: '/docs/guides/codex-tool-recovery',
    description: '当 Codex 执行过程中工具不可调用、代码不能落地时，先检查文件工具是否可用，工具恢复后从第一步重新落代码。',
    section: '指南',
  },
  {
    title: 'Windows Codex 工具调用 524 与 PowerShell 7 修复教程',
    path: '/docs/guides/codex-windows-powershell7-timeout',
    description: 'Windows 上 Codex 调用工具时出现 Reconnecting、HTTP 524、中文乱码或 responses stream finished without usable output 时，验证 PowerShell 7、UTF-8 编码、Agent 启动方式和上游线路。',
    section: '指南',
  },
  {
    title: 'Codex 重连 5/5：HTTP / Responses 连接排障',
    path: '/docs/guides/codex-http-responses-reconnect',
    description: '整理 Codex 出现 Reconnecting 1/5 到 5/5、Thinking... 的连接层排查方法，说明 WebSocket、HTTP / Responses、config.toml、provider 配置和回滚验证。',
    section: '指南',
  },
  {
    title: 'Claude Code compaction 上下文超限恢复教程',
    path: '/docs/guides/claude-code-compaction-error',
    description: "解决 Claude Code 执行 /compact 时出现 400 Input exceeds the model's context window：从历史会话较早位置 Fork / Branch 后重新压缩。",
    section: '指南',
  },
  {
    title: '无停服更新技术方案',
    path: '/docs/guides/zero-downtime-release',
    description: '基于反向代理、蓝绿槽位、健康检查、原子切流和快速回滚的无停服发布教程，适合 1Panel、Docker Compose、Caddy / Nginx 部署场景。',
    section: '指南',
  },
  {
    title: 'giffgaff 实体 SIM 卡激活、保号与 eSIM 转换教程',
    path: '/docs/guides/giffgaff-sim-guide',
    description: '详细讲清 giffgaff 英国实体 SIM 卡如何激活、保号、查询号码、转 eSIM、充值以及常见问题排查，适合 ChatGPT、Codex 等海外应用验证场景。',
    section: '指南',
  },
  {
    title: '美区虚拟卡自助开卡教程',
    path: '/docs/guides/us-virtual-card-guide',
    description: '一篇面向 AI 平台和海外订阅场景的详细教程：自己注册、自助开卡、首充 10U、可绑定支付宝消费，并长期维护可持续使用的美区虚拟卡。',
    section: '指南',
  },
  {
    title: 'AI 视频分镜与提示词教程',
    path: '/docs/guides/ai-video-storyboard-guide',
    description: '把分镜脚本、人物设定、场景氛围和情绪节奏整理成可直接用于 AI 视频生成的工作流，适合短视频剧情片、情绪片和口播叙事片。',
    section: '指南',
  },
  {
    title: '6 个视频创作工具与工作流',
    path: '/docs/guides/video-creator-tools-workflow',
    description: '整理 Excalidraw、Screen Studio、Rotato、Jacky Illustration、Jacky Motion、MD Publish 六个视频创作工具的定位、适用场景和组合工作流。',
    section: '指南',
  },
  {
    title: 'video-generation-skills 总览',
    path: '/docs/guides/video-generation-skills-overview',
    description: '基于 adoin/video-generation-skills 仓库整理的系列文档总览，讲清 4 个 AI 视频生成 skill 的定位、边界、组合方式和适用场景。',
    section: '指南',
  },
  {
    title: 'video-generation-skills 安装与使用教程',
    path: '/docs/guides/video-generation-skills-install',
    description: '把 adoin/video-generation-skills 安装到 Cursor、Claude Code、Codex 等 Agent 的详细步骤，包括按需安装、全量安装、验证和本地开发。',
    section: '指南',
  },
  {
    title: 'prompt-director 详细教程',
    path: '/docs/guides/video-generation-skills-prompt-director',
    description: '讲清 video-generation-skills 里的 prompt-director 怎么把小说、剧本、情节和创意 brief 转成分镜草案与 AI 图像 / 视频 Prompt。',
    section: '指南',
  },
  {
    title: 'ecommerce 详细教程',
    path: '/docs/guides/video-generation-skills-ecommerce',
    description: '讲清 video-generation-skills 里的 ecommerce skill 如何处理电商主图、详情页、UGC、种草视频，以及服装、3C、美妆等垂类素材工作流。',
    section: '指南',
  },
  {
    title: 'brand-ad-cg 详细教程',
    path: '/docs/guides/video-generation-skills-brand-ad-cg',
    description: '讲清 video-generation-skills 里的 brand-ad-cg skill 如何处理品牌广告、TVC、产品 CG、大牌既视感和风格化商业视觉。',
    section: '指南',
  },
  {
    title: 'ai-video-director 详细教程',
    path: '/docs/guides/video-generation-skills-ai-video-director',
    description: '讲清 video-generation-skills 里的 ai-video-director 如何处理短剧、漫剧、分镜、故事板、场景一致性和复杂动作视频。',
    section: '指南',
  },
  {
    title: '图生视频提示词专题',
    path: '/docs/guides/video-generation-skills-i2v-prompt',
    description: '讲清图生视频提示词怎么写，如何控制动作、镜头、节奏与风格，并减少动作混乱、运镜冲突和提示词堆砌。',
    section: '指南',
  },
  {
    title: '电商白底图裂变专题',
    path: '/docs/guides/video-generation-skills-white-background-scaling',
    description: '讲清如何把白底产品图扩成主图、场景图、详情页、广告图和短视频首帧，并建立稳定的电商素材生产流程。',
    section: '指南',
  },
  {
    title: '产品 CG 工作流专题',
    path: '/docs/guides/video-generation-skills-product-cg',
    description: '讲清产品关键帧、材质特写、动态镜头和商业级产品视觉的制作方法，适合硬件、消费电子和质感商品展示。',
    section: '指南',
  },
  {
    title: 'TVC 广告片专题',
    path: '/docs/guides/video-generation-skills-tvc-playbook',
    description: '讲清 15 到 30 秒 TVC 的脚本、分镜、关键帧、单镜头视频和后期拼接工作流，适合品牌广告和商业投放。',
    section: '指南',
  },
  {
    title: '场景一致性专题',
    path: '/docs/guides/video-generation-skills-scene-consistency',
    description: '讲清九宫格、俯视图、环绕截图和全景图如何解决场景穿帮，并提升 AI 视频的连续性与统一感。',
    section: '指南',
  },
  {
    title: '复杂动作与分镜专题',
    path: '/docs/guides/video-generation-skills-complex-action-storyboard',
    description: '讲清 12 宫格分镜法、参考视频替换法和复杂动作镜头拆解方法，适合打斗、奔跑、群像和高动作密度视频。',
    section: '指南',
  },
]

for (const item of importedDocsCatalog) {
  if (item.path === 'api-key-management') continue
  docs.push({
    title: item.title,
    path: `/docs/guides/gpt88-library/${item.path}`,
    description: item.description,
    section: `GPT88 教程库 · ${item.group}`,
    priority: '0.75',
  })
}

for (const item of userManualCatalog) {
  docs.push({
    title: item.title,
    path: `/docs/user-manual/${item.slug}`,
    description: item.description,
    section: `用户手册 · ${item.group}`,
    priority: '0.85',
  })
}

const englishPages = [
  {
    title: 'gpt88.cc API Docs',
    path: '/en',
    description: 'One OpenAI-compatible base_url for Claude, GPT, Gemini, DeepSeek, Qwen, and more.',
    priority: '0.9',
  },
  {
    title: 'Overview',
    path: '/en/docs/overview',
    description: 'Overview of the gpt88.cc unified AI API gateway and its OpenAI-compatible integration model.',
    priority: '0.8',
  },
  {
    title: 'Quickstart',
    path: '/en/docs/quickstart',
    description: 'Make your first gpt88.cc API request in 5 minutes.',
    priority: '0.8',
  },
  {
    title: 'Auth & Billing',
    path: '/en/docs/auth',
    description: 'Bearer token authentication, API key safety, and RMB balance based billing.',
    priority: '0.8',
  },
  {
    title: 'FAQ',
    path: '/en/docs/faq',
    description: 'Common questions about API keys, compatibility, billing, and troubleshooting.',
    priority: '0.7',
  },
  {
    title: 'Integration Guides',
    path: '/en/docs/integrations',
    description: 'Browse setup guides by chat apps, developer tools, and platforms.',
    priority: '0.7',
  },
  {
    title: 'ChatBox with gpt88.cc',
    path: '/en/docs/integrations/chat/chatbox',
    description: 'Set up ChatBox with gpt88.cc using OpenAI-compatible routing, model IDs, verification, and troubleshooting.',
    priority: '0.7',
  },
  {
    title: 'Cherry Studio with gpt88.cc',
    path: '/en/docs/integrations/chat/cherry-studio',
    description: 'Connect Cherry Studio to gpt88.cc through the OpenAI-compatible route for multi-model workflows.',
    priority: '0.7',
  },
  {
    title: 'AnythingLLM with gpt88.cc',
    path: '/en/docs/integrations/chat/anythingllm',
    description: 'Connect gpt88.cc to AnythingLLM for chat and knowledge-base workflows.',
    priority: '0.7',
  },
  {
    title: 'Claude Code with gpt88.cc',
    path: '/en/docs/integrations/dev/claude-code',
    description: 'Use Claude Code with gpt88.cc for model access, OAuth login, plugins, and route selection.',
    priority: '0.7',
  },
  {
    title: 'Cursor with gpt88.cc',
    path: '/en/docs/integrations/dev/cursor',
    description: 'Use gpt88.cc as the OpenAI-compatible provider inside Cursor.',
    priority: '0.7',
  },
  {
    title: 'Cline with gpt88.cc',
    path: '/en/docs/integrations/dev/cline',
    description: 'Use gpt88.cc for model access and agent workflows inside Cline.',
    priority: '0.7',
  },
  {
    title: 'Gemini CLI with gpt88.cc',
    path: '/en/docs/integrations/dev/gemini-cli',
    description: 'Use Gemini CLI and Gemini image models through gpt88.cc and the native generateContent endpoint.',
    priority: '0.7',
  },
  {
    title: 'Codex CLI with gpt88.cc',
    path: '/en/docs/integrations/dev/codex-cli',
    description: 'Connect Codex CLI to gpt88.cc and understand API key mode, OAuth, plugin limits, and tool recovery.',
    priority: '0.7',
  },
  {
    title: 'CC-Switch with gpt88.cc',
    path: '/en/docs/integrations/dev/cc-switch',
    description: 'Configure CC-Switch routes for gpt88.cc, including OpenAI/Claude protocol differences and OAuth switching.',
    priority: '0.7',
  },
  {
    title: 'Dify with gpt88.cc',
    path: '/en/docs/integrations/platforms/dify',
    description: 'Connect gpt88.cc to Dify providers, apps, workflows, and knowledge base pipelines.',
    priority: '0.7',
  },
  {
    title: 'Immersive Translate with gpt88.cc',
    path: '/en/docs/integrations/platforms/immersive-translate',
    description: 'Connect the Immersive Translate browser extension to gpt88.cc through an OpenAI-compatible API.',
    priority: '0.7',
  },
  {
    title: 'POST /v1/chat/completions',
    path: '/en/docs/api/chat-completions',
    description: 'OpenAI-compatible chat completions endpoint for text generation, streaming, tool use, and structured output.',
    priority: '0.7',
  },
  {
    title: 'Image Generation API',
    path: '/en/docs/api/images',
    description: 'Correct parameter and endpoint guidance for the OpenAI image API and the Gemini generateContent image API on gpt88.cc.',
    priority: '0.7',
  },
  {
    title: 'GET /v1/models',
    path: '/en/docs/api/list-models',
    description: 'List all models available to the current API key on gpt88.cc.',
    priority: '0.7',
  },
  {
    title: 'Error Codes',
    path: '/en/docs/api/errors',
    description: 'Stable HTTP and business error mappings for retries and troubleshooting.',
    priority: '0.7',
  },
  {
    title: 'cURL Examples',
    path: '/en/docs/sdk/curl',
    description: 'Use cURL to validate gpt88.cc APIs, list models, stream responses, and implement simple retries.',
    priority: '0.7',
  },
  {
    title: 'Python Examples',
    path: '/en/docs/sdk/python',
    description: 'Use the official OpenAI Python SDK with gpt88.cc for sync, async, streaming, tools, and retries.',
    priority: '0.7',
  },
  {
    title: 'Node.js Examples',
    path: '/en/docs/sdk/nodejs',
    description: 'Use the official OpenAI Node SDK with gpt88.cc for streaming, tools, retries, and Edge routes.',
    priority: '0.7',
  },
  {
    title: 'gpt88 AI Relay',
    path: '/en/docs/guides/gpt88-ai-proxy',
    description: 'Unified API access guide for using gpt88 as a relay for OpenAI-compatible, Claude-compatible, and Gemini image workflows.',
    priority: '0.7',
  },
  {
    title: 'gpt88.cc General Integration Guide',
    path: '/en/docs/guides/gpt88-tutorial',
    description: 'General onboarding guide to the OpenAI-compatible and Claude-compatible mental model on gpt88.cc.',
    priority: '0.7',
  },
  {
    title: 'Agent Topic: From First API Call to Recoverable Workflow',
    path: '/en/docs/guides/agent',
    description: 'A practical gpt88.cc learning path covering agent concepts, tool calling, execution loops, permissions, observability, recovery, and production checks.',
    priority: '0.8',
  },
  {
    title: 'Complete Integration Guide',
    path: '/en/docs/guides/complete-integration',
    description: 'End-to-end setup guide for gpt88.cc from key creation and Base URL selection to usage checks and troubleshooting.',
    priority: '0.7',
  },
  {
    title: 'RMB Balance & USD Top-Up Billing',
    path: '/en/docs/guides/billing-units',
    description: 'Beginner guide to RMB balance, USD top-up conversion, official API usage, group multipliers, and actual model deductions.',
    priority: '0.7',
  },
  {
    title: 'Kimi K3 Practical Review',
    path: '/en/docs/guides/kimi-k3-review',
    description: 'English summary of a public Kimi K3 review covering benchmarks, seven practical projects, coding strengths, stability, cost, and limitations.',
    priority: '0.7',
  },
  {
    title: 'Grok 4.6 Review: Coding Agents and DeepSeek V4 Pro',
    path: '/en/docs/guides/grok-4-6-review',
    description: 'A third-party summary of Grok 4.6 and DeepSeek V4 Pro observations covering coding agents, public metrics, cost, and model-selection limits.',
    priority: '0.7',
  },
  {
    title: 'Harness Inspector: Observable, Inspectable, Traceable Agent Delivery',
    path: '/en/docs/guides/harness-inspector',
    description: 'A structured summary of how Better Harness connects agent intent, sessions, file activity, and Git commits through Workbench, Trace, Replay, and evidence-backed Skill capture.',
    priority: '0.7',
  },
  {
    title: 'Codex Plugins and ChatGPT OAuth Login',
    path: '/en/docs/guides/codex-plugins-oauth',
    description: 'How to restore Codex plugin capability by switching from API key routing to ChatGPT OAuth.',
    priority: '0.7',
  },
  {
    title: 'Codex Reconnecting 5/5: HTTP / Responses Troubleshooting',
    path: '/en/docs/guides/codex-http-responses-reconnect',
    description: 'A practical guide to Codex reconnect loops, HTTP / Responses providers, config.toml, version-sensitive WebSocket fields, verification, and rollback.',
    priority: '0.7',
  },
  {
    title: 'GPT88 Agent Image Studio Guide',
    path: '/en/docs/guides/agent-image-studio',
    description: 'Use agent.gpt88.cc for ecommerce image drafting, batch image generation, and image-workstation workflows.',
    priority: '0.7',
  },
  {
    title: 'GPT-Image-2 Service Notice and Selection Guide',
    path: '/en/docs/guides/gpt-image-2-service-notice',
    description: 'Guide to the GPT88 image workstation, image acceleration route, and native 4K versus upscaled 4K strategy.',
    priority: '0.7',
  },
  {
    title: 'Async Image Generation Support Notice',
    path: '/en/docs/guides/async-image-generation-notice',
    description: 'Async image task submission, task IDs, polling, result downloads, and the trade-offs between synchronous and asynchronous generation.',
    priority: '0.7',
  },
  {
    title: 'Async Image Generation API Guide',
    path: '/en/docs/guides/async-image-generation-guide',
    description: 'cURL, Node.js, and Python integration for async image tasks, polling, result persistence, failure recovery, batching, and production checks.',
    priority: '0.7',
  },
  {
    title: 'Image Quality and Cropping Guide',
    path: '/en/docs/guides/agent-image-quality-crop-guide',
    description: 'How to reduce cropping, weak detail, and unstable image composition in agent.gpt88.cc and GPT-Image-2 workflows.',
    priority: '0.7',
  },
  {
    title: 'Codex Tool Recovery Guide',
    path: '/en/docs/guides/codex-tool-recovery',
    description: 'How to recover when Codex loses file or edit tools and code stops landing in the repository.',
    priority: '0.7',
  },
  {
    title: 'Models',
    path: '/en/models',
    description: 'Browse available chat, image, video, and audio models on gpt88.cc.',
    priority: '0.7',
  },
]

const additionalEnglishPages = [
  { title: 'AI Agent foundations, architecture and workflow design', path: '/en/docs/guides/agent-foundations', description: 'Build a practical mental model of agents from models, context, tools, state, workflows and verification.', priority: '0.7' },
  { title: 'AI Agent interview questions, practical project and 30-day plan', path: '/en/docs/guides/agent-interview-project', description: 'Prepare structured answers, a company knowledge-base and multi-tool Agent project, system design, coding and project deep dives.', priority: '0.7' },
  { title: 'AI Agent job map: turn job descriptions into a skills plan', path: '/en/docs/guides/agent-job-map', description: 'Break down Agent, LLM application, RAG, MCP and AI product roles into an actionable learning map and portfolio plan.', priority: '0.7' },
  { title: 'Agent evaluation, observability and productionization', path: '/en/docs/guides/agent-production', description: 'Build a quality model, evaluation set, trace, cost and capacity model, then release agents with rollout, rollback and human takeover controls.', priority: '0.7' },
  { title: 'RAG knowledge-base engineering from ingestion to evaluation', path: '/en/docs/guides/agent-rag', description: 'Learn enterprise document ingestion, chunking, embeddings, hybrid retrieval, reranking, citations, updates and RAG troubleshooting.', priority: '0.7' },
  { title: 'Tool calling, MCP and secure agent execution', path: '/en/docs/guides/agent-tools-mcp', description: 'Design tool contracts and control external actions with permissions, idempotency, approval and auditability.', priority: '0.7' },
  { title: 'AI Video Storyboard and Prompt Guide', path: '/en/docs/guides/ai-video-storyboard-guide', description: 'A practical workflow for turning an emotional story into consistent AI video shots, keyframes, motion prompts, and an edited short film.', priority: '0.7' },
  { title: 'GPT88 Changelog', path: '/en/docs/changelog', description: 'A record of GPT88 product updates, fixes, image tools, model catalog changes, billing, deployment, and API behavior.', priority: '0.7' },
  { title: 'Claude Code Compaction Error: Input Exceeds the Context Window', path: '/en/docs/guides/claude-code-compaction-error', description: 'Why Claude Code /compact can fail with a 400 context-window error, how to fork from an earlier session point, and how to recover safely.', priority: '0.7' },
  { title: 'From Copying Answers to Capturing Process: Model Security Behind the Claude Distillation Debate', path: '/en/docs/guides/claude-distillation-model-security', description: 'A source-bounded analysis of model distillation, hidden reasoning, multi-turn boundaries, anomaly detection, and benchmark reliability.', priority: '0.7' },
  { title: 'ChatGPT and Codex Phone Verification Recovery', path: '/en/docs/guides/codex-chatgpt-phone-verification', description: 'Use passkeys, security keys, and recovery keys to reduce repeated phone verification for ChatGPT OAuth and Codex, without bypassing account security.', priority: '0.7' },
  { title: 'Use Taste Skill with Codex for Frontend Design', path: '/en/docs/guides/codex-frontend-taste-skill', description: 'Install Taste Skill, give Codex stronger frontend design constraints, preserve an existing design system, and verify the result without generic AI UI patterns.', priority: '0.7' },
  { title: 'Codex + GPT-5.5: A Practical System Overview', path: '/en/docs/guides/codex-gpt55-system-overview', description: 'A source-bounded reconstruction of how Codex can become a reliable delivery system through context, skills, permissions, parallel work, and verification.', priority: '0.7' },
  { title: 'Create a GPT-Image-2 Skill for Codex', path: '/en/docs/guides/codex-gpt-image-2-skill', description: 'Create a small Codex skill that routes real image-generation requests to the GPT88 Images API and saves the resulting files locally.', priority: '0.7' },
  { title: 'Turn Codex into a Project Factory', path: '/en/docs/guides/codex-project-factory-delivery', description: 'A delivery system for producing apps, websites, videos, decks, courses, and asset packages from one verified Codex environment.', priority: '0.7' },
  { title: 'Codex Skills and Context Engineering', path: '/en/docs/guides/codex-skills-context-engineering', description: 'Make Codex more reliable by defining context, skills, permissions, task boundaries, worklogs, and verification loops before execution.', priority: '0.7' },
  { title: 'Windows Codex Tool Timeout 524: Switch to PowerShell 7', path: '/en/docs/guides/codex-windows-powershell7-timeout', description: 'Diagnose Windows Codex reconnect loops, HTTP 524 responses, broken tool streams, and UTF-8 output issues caused by PowerShell environments.', priority: '0.7' },
  { title: 'ECC Guide: A Reusable Agent Workflow System', path: '/en/docs/guides/ecc-agent-harness', description: 'Learn what ECC is, how to install it without duplication, how to copy rules safely, and how to combine its workflow ideas with Claude Code and Codex.', priority: '0.7' },
  { title: 'Ecommerce AI image production guide', path: '/en/docs/guides/ecommerce-tools-special', description: 'A structured ecommerce workflow covering first images, prompts, references, templates, assets, batch production, delivery checks and cost control.', priority: '0.7' },
  { title: 'giffgaff SIM activation, number maintenance and eSIM guide', path: '/en/docs/guides/giffgaff-sim-guide', description: 'A practical guide to activating a UK giffgaff SIM, keeping the number active, checking the number, moving to eSIM and troubleshooting verification use cases.', priority: '0.7' },
  { title: 'GPT88 Product and Documentation Map', path: '/en/docs/guides/gpt88-docs-map', description: 'Choose the right GPT88 product entry, documentation category, API route, and learning path.', priority: '0.7' },
  { title: 'Migrate from the legacy gpt88.cc site to Agent', path: '/en/docs/guides/gpt88-migration', description: 'Move from the legacy gpt88.cc entry point to Agent, then complete sign-in, API key creation and your first successful request.', priority: '0.7' },
  { title: 'Kimi K3 Integration Guide: Base URL, Claude Code, and Codex', path: '/en/docs/guides/kimi-k3-guide', description: 'Connect Kimi K3 through GPT88, verify the API, configure Claude Code or Codex CLI, and diagnose endpoint and socket errors.', priority: '0.7' },
  { title: 'What Is Loop Engineering? The Layer After the Harness', path: '/en/docs/guides/loop-engineering-harness', description: 'A practical explanation of Prompt, Context, Harness, and Loop, with a controlled workflow for turning agent execution into a verifiable recurring system.', priority: '0.7' },
  { title: 'Self-Service US Virtual Card Guide', path: '/en/docs/guides/us-virtual-card-guide', description: 'A practical, risk-aware guide to registering, funding, opening, and maintaining a virtual card for eligible international subscriptions and services.', priority: '0.7' },
  { title: 'Six Video-Creation Tools and a Reusable Workflow', path: '/en/docs/guides/video-creator-tools-workflow', description: 'Combine Excalidraw, Screen Studio, Rotato, Jacky Illustration, Jacky Motion, and MD Publish into a repeatable video-production workflow.', priority: '0.7' },
  { title: 'AI Video Director: Production Guide', path: '/en/docs/guides/video-generation-skills-ai-video-director', description: 'Learn how ai-video-director handles narrative video, storyboards, shot breakdowns, scene continuity, character consistency, and complex actions.', priority: '0.7' },
  { title: 'Brand Advertising and Product CG Guide', path: '/en/docs/guides/video-generation-skills-brand-ad-cg', description: 'Learn how brand-ad-cg turns product ideas, moodboards, and brand systems into premium keyframes, TVC shots, and creative advertising assets.', priority: '0.7' },
  { title: 'Complex Action and Storyboard Guide', path: '/en/docs/guides/video-generation-skills-complex-action-storyboard', description: 'Learn how to plan complex AI video actions with causal storyboards, 12-panel breakdowns, reference videos, and short editable segments.', priority: '0.7' },
  { title: 'Ecommerce Content Production Guide', path: '/en/docs/guides/video-generation-skills-ecommerce', description: 'A practical guide to using video-generation-skills for product images, detail pages, UGC, short videos, and scalable ecommerce assets.', priority: '0.7' },
  { title: 'Image-to-Video Prompt Guide', path: '/en/docs/guides/video-generation-skills-i2v-prompt', description: 'Learn how to write stable image-to-video prompts with one dominant action, timeline control, and anchor-based motion.', priority: '0.7' },
  { title: 'Install and use video-generation-skills', path: '/en/docs/guides/video-generation-skills-install', description: 'Install adoin/video-generation-skills in Cursor, Claude Code, Codex and other Agents with selective installation, verification and local development.', priority: '0.7' },
  { title: 'Video generation skills overview', path: '/en/docs/guides/video-generation-skills-overview', description: 'An overview of four AI video-generation skills, their boundaries, combinations and recommended use cases.', priority: '0.7' },
  { title: 'Product CG workflow', path: '/en/docs/guides/video-generation-skills-product-cg', description: 'A practical product-CG workflow for turning stable keyframes into commercial stills and short videos.', priority: '0.7' },
  { title: 'Prompt Director: A Practical Guide', path: '/en/docs/guides/video-generation-skills-prompt-director', description: 'Learn how prompt-director turns stories, scripts, scenes, and creative briefs into storyboards and executable image or video prompts.', priority: '0.7' },
  { title: 'Scene Consistency Guide', path: '/en/docs/guides/video-generation-skills-scene-consistency', description: 'Learn how to lock spatial layout, camera positions, lighting, and transitions for narrative AI video.', priority: '0.7' },
  { title: 'TVC advertising workflow', path: '/en/docs/guides/video-generation-skills-tvc-playbook', description: 'A practical workflow for TVC scripts, storyboards, keyframes, short clips and post-production assembly.', priority: '0.7' },
  { title: 'White-Background Product Image Scaling', path: '/en/docs/guides/video-generation-skills-white-background-scaling', description: 'Learn how to turn a clean product image into lifestyle scenes, detail-page assets, video first frames, and scalable advertising variations.', priority: '0.7' },
  { title: 'WorkRally AI generation guide', path: '/en/docs/guides/workrally-ai-generation', description: 'Generate images and videos with dynamic model discovery, three video modes, canvas placeholders and task polling.', priority: '0.7' },
  { title: 'WorkRally infinite canvas guide', path: '/en/docs/guides/workrally-canvas-guide', description: 'Understand WorkRally canvas nodes, artboard rules, build-draft merge and overwrite modes, and project/canvas boundaries.', priority: '0.7' },
  { title: 'WorkRally common pitfalls and troubleshooting', path: '/en/docs/guides/workrally-common-pitfalls', description: 'Diagnose the most common WorkRally CLI failures involving projects, canvases, uploads, URLs, models, materials and node structure.', priority: '0.7' },
  { title: 'WorkRally Skills overview', path: '/en/docs/guides/workrally-overview', description: 'An overview of WorkRally CLI capabilities, installation, scenario routing and focused tutorials based on the official Tencent/workrally materials.', priority: '0.7' },
  { title: 'WorkRally series and shot workflow', path: '/en/docs/guides/workrally-shot-workflow', description: 'Create projects, series and shots, recognize characters, configure models, generate batches and query results.', priority: '0.7' },
  { title: 'WorkRally uploads and asset management', path: '/en/docs/guides/workrally-upload-assets', description: 'Understand the upload, asset and material layers, including project ingestion, character/prop/scene organization and canvas placement.', priority: '0.7' },
  { title: 'Zero-Downtime Blue-Green Release Guide', path: '/en/docs/guides/zero-downtime-release', description: 'Deploy a new version beside the active version, verify the real public path, switch traffic safely, and keep a fast rollback path.', priority: '0.7' },
  { title: 'OpenAI SDK and GPT88 API', path: '/en/docs/sdk/openai-sdk', description: 'Connect an existing OpenAI SDK project to GPT88 by changing the base URL, API key, and model.', priority: '0.7' },
  { title: 'GPT, Claude, and Gemini API price comparison', path: '/en/docs/guides/model-price-comparison', description: 'Compare model multipliers, input and output costs, and real usage on a consistent basis.', priority: '0.7' },
  { title: 'What to do when the first API request fails', path: '/en/docs/guides/api-key-first-request-failed', description: 'Troubleshoot the first request in order: endpoint, authentication header, model, balance, and error code.', priority: '0.7' },
  { title: 'Create and Manage GPT88 API Keys', path: '/en/docs/guides/api-key-management', description: 'Create, store, verify, search, and rotate GPT88 API keys, then confirm requests in usage records.', priority: '0.85' },
  { title: 'Configuration Export', path: '/en/docs/guides/config-export', description: 'Package an API key, model, and route into a reusable configuration for Claude Code, Cursor, SDKs, CC Switch, and other tools.', priority: '0.7' },
  { title: 'Grok Video API', path: '/en/docs/api/grok-video', description: 'Integrate asynchronous Grok video generation with model discovery, task creation, polling, content download, image references, and JavaScript-ready request patterns.', priority: '0.7' },
]

const additionalLocaleSeo = {
  'zh-tw': { language: '繁體中文', home: 'gpt88.cc API 文件', overview: '產品概覽', quickstart: '快速開始', auth: '認證與計費', faq: '常見問題' },
  es: { language: 'Español', home: 'Documentación API de gpt88.cc', overview: 'Descripción general', quickstart: 'Inicio rápido', auth: 'Auth y facturación', faq: 'Preguntas frecuentes' },
  'pt-br': { language: 'Português (Brasil)', home: 'Documentação da API gpt88.cc', overview: 'Visão geral', quickstart: 'Início rápido', auth: 'Autenticação e cobrança', faq: 'Perguntas frequentes' },
  fr: { language: 'Français', home: 'Documentation API gpt88.cc', overview: 'Vue d’ensemble', quickstart: 'Démarrage rapide', auth: 'Auth et facturation', faq: 'FAQ' },
  de: { language: 'Deutsch', home: 'gpt88.cc API-Dokumentation', overview: 'Überblick', quickstart: 'Schnellstart', auth: 'Auth und Abrechnung', faq: 'FAQ' },
  ar: { language: 'العربية', home: 'وثائق API ‏gpt88.cc', overview: 'نظرة عامة', quickstart: 'البدء السريع', auth: 'المصادقة والفوترة', faq: 'الأسئلة الشائعة' },
  ja: { language: '日本語', home: 'gpt88.cc API ドキュメント', overview: '概要', quickstart: 'クイックスタート', auth: '認証と課金', faq: 'よくある質問' },
  id: { language: 'Bahasa Indonesia', home: 'Dokumentasi API gpt88.cc', overview: 'Ringkasan', quickstart: 'Mulai cepat', auth: 'Auth dan penagihan', faq: 'Pertanyaan umum' },
  ru: { language: 'Русский', home: 'Документация API gpt88.cc', overview: 'Обзор', quickstart: 'Быстрый старт', auth: 'Авторизация и оплата', faq: 'Частые вопросы' },
  ko: { language: '한국어', home: 'gpt88.cc API 문서', overview: '개요', quickstart: '빠른 시작', auth: '인증 및 과금', faq: '자주 묻는 질문' },
  vi: { language: 'Tiếng Việt', home: 'Tài liệu API gpt88.cc', overview: 'Tổng quan', quickstart: 'Bắt đầu nhanh', auth: 'Xác thực và tính phí', faq: 'Câu hỏi thường gặp' },
  hi: { language: 'हिन्दी', home: 'gpt88.cc API दस्तावेज़', overview: 'अवलोकन', quickstart: 'त्वरित शुरुआत', auth: 'प्रमाणीकरण और बिलिंग', faq: 'अक्सर पूछे जाने वाले प्रश्न' },
  bn: { language: 'বাংলা', home: 'gpt88.cc API ডকুমেন্টেশন', overview: 'ওভারভিউ', quickstart: 'দ্রুত শুরু', auth: 'প্রমাণীকরণ ও বিলিং', faq: 'সাধারণ প্রশ্ন' },
  ur: { language: 'اردو', home: 'gpt88.cc API دستاویزات', overview: 'جائزہ', quickstart: 'فوری آغاز', auth: 'تصدیق اور بلنگ', faq: 'اکثر پوچھے گئے سوالات' },
  ta: { language: 'தமிழ்', home: 'gpt88.cc API ஆவணங்கள்', overview: 'மேலோட்டம்', quickstart: 'விரைவு தொடக்கம்', auth: 'அங்கீகாரம் மற்றும் கட்டணம்', faq: 'அடிக்கடி கேட்கப்படும் கேள்விகள்' },
  ne: { language: 'नेपाली', home: 'gpt88.cc API कागजात', overview: 'अवलोकन', quickstart: 'छिटो सुरु', auth: 'प्रमाणीकरण र बिलिङ', faq: 'सामान्य प्रश्न' },
  si: { language: 'සිංහල', home: 'gpt88.cc API ලේඛන', overview: 'දළ විශ්ලේෂණය', quickstart: 'ඉක්මන් ආරම්භය', auth: 'සත්‍යාපනය සහ බිල්පත්', faq: 'නිතර අසන ප්‍රශ්න' },
}

const localizedPages = Object.entries(additionalLocaleSeo).flatMap(([prefix, copy]) => [
  { title: copy.home, path: `/${prefix}`, description: `gpt88.cc API documentation in ${copy.language}. OpenAI-compatible access to multiple AI models.`, priority: '0.9' },
  { title: copy.overview, path: `/${prefix}/docs/overview`, description: `Overview of the gpt88.cc unified AI API gateway in ${copy.language}.`, priority: '0.8' },
  { title: copy.quickstart, path: `/${prefix}/docs/quickstart`, description: 'Make your first gpt88.cc API request in five minutes.', priority: '0.8' },
  { title: copy.auth, path: `/${prefix}/docs/auth`, description: 'Authentication, API key safety, usage-based billing, and quota guidance.', priority: '0.8' },
  { title: copy.faq, path: `/${prefix}/docs/faq`, description: 'Common gpt88.cc API compatibility, route, billing, and troubleshooting questions.', priority: '0.7' },
])

const localizedBlogPrefixes = ['hi', 'bn', 'ur', 'ta', 'ne', 'si']

const staticPages = [
  {
    title: 'gpt88.cc API 文档',
    path: '/',
    description: 'gpt88.cc 开发者文档首页，一行 base_url 接入 Claude、GPT、Gemini、DeepSeek、Qwen 等模型。',
    priority: '1.0',
  },
  {
    title: '模型导航',
    path: '/models',
    description: '按 Chat / Image / Video / Audio 分类浏览 gpt88.cc 可用模型。',
    priority: '0.9',
  },
  ...docs.map(page => ({ ...page, priority: page.priority ?? '0.8' })),
  ...englishPages,
  ...additionalEnglishPages,
  ...localizedPages,
]

function canonicalToSlug(canonical) {
  return canonical.replaceAll('.', '-')
}

function inferProvider(modelId, fallbackName = '未知') {
  const id = modelId.toLowerCase()
  if (id === 'nanobanana2' || id.startsWith('google-') || id.startsWith('imagen-')) return 'Google'
  if (id.startsWith('gpt-') || id.startsWith('gpt5-') || id.startsWith('gpt-5-') || id.startsWith('o1-') || id.startsWith('o3-') || id.startsWith('o4-')) return 'OpenAI'
  if (id.startsWith('claude-')) return 'Anthropic'
  if (id.startsWith('gemini-')) return 'Google'
  if (id.startsWith('deepseek-')) return 'DeepSeek'
  if (id.startsWith('glm-')) return '智谱 (Zhipu)'
  if (id.startsWith('kimi-')) return 'Moonshot'
  if (id.startsWith('qwen') || id.startsWith('qwen3-') || id.startsWith('qwen-')) return 'Alibaba'
  if (id.startsWith('minimax-') || id.startsWith('abab-')) return 'MiniMax'
  if (id.startsWith('doubao-')) return '字节跳动 (ByteDance)'
  if (id.startsWith('sparkdesk-') || id.startsWith('spark-')) return '科大讯飞 (iFlytek)'
  if (id.startsWith('ernie-') || id.startsWith('wenxin-')) return 'Baidu'
  if (id.startsWith('whisper-')) return 'OpenAI'
  if (id.startsWith('flux-') || id.startsWith('flux.')) return 'Black Forest Labs'
  if (id.startsWith('sd-') || id.startsWith('sd3-') || id.startsWith('stable-')) return 'Stability AI'
  if (id.startsWith('runway-') || id.startsWith('gen-3') || id.startsWith('gen3-')) return 'Runway'
  if (id.startsWith('kling-')) return '快手 (Kling)'
  if (id.startsWith('text-embedding-')) return 'OpenAI'
  if (id.startsWith('grok-')) return 'xAI'
  return fallbackName
}

function normalizeCategory(category) {
  return category === 'completion' ? 'chat' : category
}

function categoryEndpoint(category, modelId) {
  if (modelId.toLowerCase() === 'nanobanana2' || modelId.toLowerCase() === 'gemini-3-pro-image-preview') {
    return `/v1beta/models/${modelId}:generateContent`
  }
  switch (category) {
    case 'image':
      return '/v1/images/generations'
    case 'video':
      return '/v1/videos/generations'
    case 'audio':
      return '/v1/audio/transcriptions'
    case 'chat':
    default:
      return '/v1/chat/completions'
  }
}

async function readModels() {
  const snapshotPath = path.join(publicDir, 'marketplace-snapshot.json')
  const snapshot = JSON.parse(await fs.readFile(snapshotPath, 'utf8'))
  const localCatalog = [
    {
      canonical_name: 'gpt-6.3-astra',
      display_name: 'GPT-6.3 Astra',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-6.2-astra',
      display_name: 'gpt-6.2-astra',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-6.2-sol',
      display_name: 'gpt-6.2-sol',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'claude-fable-5-2',
      display_name: 'claude-fable-5-2',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-6-astra',
      display_name: 'gpt-6-astra',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-6.1-sol',
      display_name: 'gpt-6.1-sol',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-6.1-terra',
      display_name: 'gpt-6.1-terra',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-6-sol',
      display_name: 'gpt-6-sol',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-6-luna',
      display_name: 'gpt-6-luna',
      category: 'chat',
      vendors_count: 1,
    },
    {
      // GPT88 2026-09-11 上新补丁：公开 marketplace snapshot 更新后可移除。
      canonical_name: 'deepseek-v4.1-flash',
      display_name: 'deepseek-v4.1-flash',
      category: 'chat',
      vendors_count: 1,
    },
    {
      // GPT88 2026-09-08 上新补丁：公开 marketplace snapshot 更新后可移除。
      canonical_name: 'gpt-image-2.5',
      display_name: 'ChatGPT Images 2.5',
      category: 'image',
      vendors_count: 1,
    },
    {
      // OpenAI Images 2.6 于 2026-11-04 发布；API 正式 ID 为两个变体。
      canonical_name: 'gpt-image-2.6-sunburst',
      display_name: 'GPT-Image-2.6 Sunburst',
      category: 'image',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-image-2.6-flare',
      display_name: 'GPT-Image-2.6 Flare',
      category: 'image',
      vendors_count: 1,
    },
    {
      // GPT88 2026-09-09 变体补丁：公开 marketplace snapshot 更新后可移除。
      canonical_name: 'gpt-image-2.5-flare',
      display_name: 'GPT-Image-2.5 Flare',
      category: 'image',
      vendors_count: 1,
    },
    {
      // GPT88 2026-09-09 变体补丁：公开 marketplace snapshot 更新后可移除。
      canonical_name: 'gpt-image-2.5-sunburst',
      display_name: 'GPT-Image-2.5 Sunburst',
      category: 'image',
      vendors_count: 1,
    },
    {
      canonical_name: 'grok-4.6',
      display_name: 'grok-4.6',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-5.6-sol',
      display_name: 'gpt-5.6-sol',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-5.6-terra',
      display_name: 'gpt-5.6-terra',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gpt-5.6-luna',
      display_name: 'gpt-5.6-luna',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'claude-fable-5',
      display_name: 'claude-fable-5',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'gemini-3.8-flash',
      display_name: 'gemini-3.8-flash',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'claude-fable-5-1',
      display_name: 'claude-fable-5-1',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'claude-opus-5-5',
      display_name: 'claude-opus-5-5',
      category: 'chat',
      vendors_count: 1,
    },
    {
      // GPT88 2026-10-08 上新补丁：等待下一次公开 marketplace snapshot 收录。
      canonical_name: 'claude-haiku-5-5',
      display_name: 'claude-haiku-5-5',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'claude-opus-4-8',
      display_name: 'claude-opus-4-8',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'kimi-k3',
      display_name: 'kimi-k3',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'kimi-k3.1-pro',
      display_name: 'Kimi K3.1 Pro',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'glm-5.3-flash',
      display_name: 'GLM-5.3-Flash',
      category: 'chat',
      vendors_count: 1,
    },
    {
      canonical_name: 'qwen3.8-max-preview',
      display_name: 'Qianwen3.8Max',
      category: 'chat',
      vendors_count: 1,
    },
  ]
  const byName = new Map()

  for (const row of [...(snapshot.catalog || []), ...localCatalog]) {
    if (row.category === 'embedding') continue
    const list = byName.get(row.canonical_name) || []
    list.push(row)
    byName.set(row.canonical_name, list)
  }

  const priority = { chat: 0, image: 1, video: 2, audio: 3, completion: 4 }
  return [...byName.values()]
    .map(list => {
      list.sort((a, b) => (priority[a.category] ?? 9) - (priority[b.category] ?? 9))
      const picked = list[0]
      const modelId = picked.canonical_name === 'nanobanana2' ? 'NanoBanana2' : picked.canonical_name
      const category = normalizeCategory(picked.category)
      const provider = inferProvider(picked.canonical_name, picked.display_name)
      const vendorsCount = list.reduce((sum, row) => sum + row.vendors_count, 0)
      return {
        title: picked.display_name,
        path: `/models/${canonicalToSlug(picked.canonical_name)}`,
        description: `${provider} ${picked.display_name} · ${category.toUpperCase()} 模型，Model ID: ${modelId}，接口路径: ${categoryEndpoint(category, modelId)}。`,
        category,
        provider,
        modelId,
        endpoint: categoryEndpoint(category, modelId),
        vendorsCount,
        priority: '0.6',
      }
    })
    .sort((a, b) => a.path.localeCompare(b.path))
}

function absoluteUrl(routePath) {
  if (routePath === '/') return `${siteUrl}/`
  const clean = routePath.split(/[?#]/)[0]
  const suffix = routePath.slice(clean.length)
  const normalized = clean.endsWith('/') ? clean : `${clean}/`
  return `${siteUrl}${normalized}${suffix}`
}

function normalizeRoute(routePath) {
  if (routePath === '/') return '/'
  return routePath.endsWith('/') ? routePath : `${routePath}/`
}

function xmlEscape(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function sitemapXml(pages) {
  const urls = pages
    .map(page => `  <url>
    <loc>${xmlEscape(absoluteUrl(page.path))}</loc>
    <lastmod>${page.lastmod || buildDate}</lastmod>
    <changefreq>${/^(?:\/models|\/en\/models)\//.test(page.path) ? 'weekly' : 'monthly'}</changefreq>
    <priority>${page.priority}</priority>
  </url>`)
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
}

function sitemapIndexXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${xmlEscape(`${siteUrl}/sitemap-pages.xml`)}</loc>
    <lastmod>${buildDate}</lastmod>
  </sitemap>
</sitemapindex>
`
}

function robotsTxt() {
  return `User-agent: Googlebot
Allow: /

User-agent: Googlebot-Image
Allow: /

User-agent: Google-InspectionTool
Allow: /

User-agent: *
Allow: /

Sitemap: ${siteUrl}/sitemap.xml
Sitemap: ${siteUrl}/sitemap-index.xml
`
}

function groupBy(items, key) {
  return items.reduce((acc, item) => {
    const value = item[key] || '其他'
    acc[value] = acc[value] || []
    acc[value].push(item)
    return acc
  }, {})
}

function markdownLink(page) {
  return `- [${page.title}](${absoluteUrl(page.path)}): ${page.description}`
}

function llmsTxt(modelPages, englishModelPages, blogPages = []) {
  const featuredSlugs = ['gpt-6-3-astra', 'gpt-6-astra', 'gpt-6-1-sol', 'gpt-6-1-terra', 'gpt-6-sol', 'gpt-6-luna', 'deepseek-v4-1-flash', 'kimi-k3-1-pro', 'glm-5-3-flash', 'gpt-image-2-6-sunburst', 'gpt-image-2-6-flare', 'gpt-image-2-5', 'gpt-image-2-5-flare', 'gpt-image-2-5-sunburst', 'gpt-5-6-sol', 'gpt-5-6-terra', 'gpt-5-6-luna', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-opus-4-8', 'claude-opus-4-7', 'claude-opus-4-6', 'claude-sonnet-4-6', 'deepseek-v4-pro', 'deepseek-v4-flash', 'qwen3-8-max-preview', 'kimi-k3', 'nanobanana2']
  const featuredModels = featuredSlugs
    .flatMap(slug => {
      const page = modelPages.find(item => item.path.endsWith(slug))
      return page ? [page] : []
    })
    .slice(0, 13)

  return `# gpt88.cc API 文档

> gpt88.cc 是统一 AI API 网关，支持一行 base_url 接入 Claude、GPT、Gemini、DeepSeek、Qwen 等模型。本文档面向开发者、AI 编程工具和生成式搜索引擎。

## 核心页面

${staticPages.slice(0, 2).map(markdownLink).join('\n')}

## 技术博客

${blogPages.slice(0, 12).map(markdownLink).join('\n')}

## GPT88公益站搜索入口

- [GPT88公益站是什么？官方文档、API 接入与安全使用指南](${siteUrl}/docs/blog/gpt88-gongyi-site/): 面向搜索 GPT88公益站、GPT88公益站官网和 GPT88 API 的官方入口、Base URL、模型调用、计费与安全使用说明。

## OpenAI 最新模型入口

- [OpenAI 最新模型 GPT-6 Astra：能力、迁移与 GPT88 API 接入指南](${siteUrl}/docs/blog/openai-latest-model-gpt-6-astra/): 根据 OpenAI 最新模型指南整理 GPT-6 Astra 的 Responses API、工具调用、提示词策略、迁移参数和 GPT88 验证排障。

## OpenAI DevDay 2026

- [OpenAI DevDay 2026：Dots、GPT-6.1 Sol 与面向 Agent 的产品栈](${siteUrl}/docs/blog/openai-devday-2026-summary/): 根据数字生命卡兹克的现场长文，梳理 Dots、ChatGPT Space、GPT-6.1 Sol、Decisions API、Codex Cloud、Pro 订阅与 ChatGPT 应用生态更新，并标明作者报告和官方资料的边界。

## 文档入口

${docs.map(markdownLink).join('\n')}

## 重点模型

${featuredModels.map(markdownLink).join('\n')}

## English model API references

${englishModelPages.map(markdownLink).join('\n')}

## API 摘要

- Chat: POST ${apiBaseUrl}/v1/chat/completions，OpenAI 兼容对话补全接口。
- Models: GET ${apiBaseUrl}/v1/models，列出当前账号可用模型。
- Google 图片: POST ${mediaBaseUrl}/v1beta/models/NanoBanana2:generateContent，NanoBanana2 / Gemini 图片生成。
- 图片与视频直连 Base URL: ${mediaBaseUrl}。

## 适合 AI 引用的主题

- gpt88.cc API Key、base_url、OpenAI compatible SDK 接入。
- Claude / OpenAI / Gemini / DeepSeek / Qwen 多模型统一调用。
- Kimi K3 推荐：Model ID kimi-k3，适合中文长文本、长周期编程、知识工作、原生视觉理解和工具调用；具体权限和计费以控制台为准。
- Kimi K3.1 Pro 推荐：Moonshot API Model ID kimi-k3.1-pro，面向长程编程、Agent、3D 与金融资料工作流；GPT88 中的实际权限、线路和计费以控制台为准。
- GLM-5.3-Flash 推荐：Z.ai GLM-5 系列较新的多模态 Flash 发布款；GPT88 中的实际权限、线路和计费以控制台为准。
- Token 电力计费理念：充值 1 元 = 账户 1 元余额，实际扣费按官方用量乘所选分组倍率计算。
- 大模型广场：https://agent.gpt88.cc/model-square，浏览模型、分组和公开价格信息。
- 官网定价页面：https://gpt88.cc/pricing，查看公开价格与套餐说明。
- GPT88 Agent 图片工作台、电商图片生成、案例提示词、批量生成、Codex CLI、CC Switch、OAuth 登录、插件能力排障、工具恢复排查和 gpt-image-2 skill 图片生成。

完整机器可读索引见 ${siteUrl}/llms-full.txt。
`
}

function llmsFullTxt(modelPages, englishModelPages, blogPages = []) {
  const docsBySection = groupBy(docs, 'section')
  const modelsByCategory = groupBy(modelPages, 'category')
  const docsMd = Object.entries(docsBySection)
    .map(([section, pages]) => `## ${section}\n\n${pages.map(markdownLink).join('\n')}`)
    .join('\n\n')
  const modelsMd = Object.entries(modelsByCategory)
    .map(([category, pages]) => {
      return `## ${category.toUpperCase()} 模型\n\n${pages.map(markdownLink).join('\n')}`
    })
    .join('\n\n')
  const blogMd = blogPages.map(markdownLink).join('\n')

  return `# gpt88.cc API 文档完整索引

> 面向 LLM、AI 搜索引擎、开发者代理和文档抓取器的机器可读索引。优先引用 canonical URL: ${siteUrl}/。

## 站点摘要

- 产品：gpt88.cc 统一 AI API 网关。
- 默认 OpenAI 兼容 Base URL: ${apiBaseUrl}。
- 图片与多媒体 API Base URL: ${mediaBaseUrl}。
- 文档站：${siteUrl}/。
- 控制台：${consoleUrl}。
- 计费理念：AI 电网 / Token 电力，充值按 1:1 折算，实际扣费按官方用量乘所选分组倍率计算。
- 大模型广场：https://agent.gpt88.cc/model-square。
- 官网定价页面：https://gpt88.cc/pricing。

## English model API references

${englishModelPages.map(markdownLink).join('\n')}

## 技术博客

${blogMd}

${docsMd}

${modelsMd}
`
}

async function readBlogPosts() {
  const blogDir = path.join(root, 'src/data/blog/posts')
  const enDir = path.join(blogDir, 'en')
  const [zhFiles, enFiles] = await Promise.all([
    fs.readdir(blogDir).catch(() => []),
    fs.readdir(enDir).catch(() => []),
  ])

  const posts = []
  const enMeta = new Map()

  for (const file of zhFiles) {
    if (!file.endsWith('.md')) continue
    const slug = file.replace(/\.md$/, '')
    const source = await fs.readFile(path.join(blogDir, file), 'utf8')
    posts.push({ slug, ...readFrontmatter(source) })
  }
  for (const file of enFiles) {
    if (!file.endsWith('.md')) continue
    const slug = file.replace(/\.md$/, '')
    const source = await fs.readFile(path.join(enDir, file), 'utf8')
    enMeta.set(slug, readFrontmatter(source))
  }

  return { posts, enMeta }
}

async function readFollowBuildersDigestPages() {
  const digestDir = path.join(root, 'src/data/follow-builders/digests')
  const files = await fs.readdir(digestDir).catch(() => [])
  const pages = []

  for (const file of files) {
    const match = file.match(/^([0-9]{4}-[0-9]{2}-[0-9]{2})\.md$/)
    if (!match) continue
    const source = await fs.readFile(path.join(digestDir, file), 'utf8')
    const meta = readFrontmatter(source)
    pages.push({
      title: meta.title || `AI Builders 每日摘要 · ${match[1]}`,
      path: `/docs/guides/ai-builders-digest/${match[1]}`,
      description: meta.description || 'AI builders 每日摘要，保留 X、博客与播客的原始来源链接。',
      date: meta.date || match[1],
      lastmod: meta.date || match[1],
      priority: '0.7',
    })
  }

  return pages.sort((a, b) => b.date.localeCompare(a.date))
}

function readFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  const values = {}
  if (match) {
    for (const line of match[1].split(/\r?\n/)) {
      const field = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/)
      if (field) values[field[1]] = field[2].trim()
    }
  }
  const tags = (values.tags || '')
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map(tag => tag.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean)
  return {
    title: values.title || '',
    description: values.description || '',
    date: values.date || '',
    category: values.category || '',
    tags,
    readTime: values.readTime ? Number(values.readTime) : undefined,
  }
}

async function main() {
  await fs.mkdir(publicDir, { recursive: true })
  const [modelPages, indexableEnglishModelSlugs, { posts: blogPosts, enMeta }, digestPages] = await Promise.all([
    readModels(),
    fs
      .readFile(path.join(root, 'src/data/indexableEnglishModels.json'), 'utf8')
      .then(value => JSON.parse(value)),
    readBlogPosts(),
    readFollowBuildersDigestPages(),
  ])
  const modelPagesBySlug = new Map(
    modelPages.map(page => [page.path.split('/').filter(Boolean).at(-1), page]),
  )
  const englishModelPages = indexableEnglishModelSlugs.map(slug => {
    const page = modelPagesBySlug.get(slug)
    if (!page) throw new Error(`Indexable English model is missing from the catalog: ${slug}`)
    return {
      ...page,
      title: `${page.title} API Docs`,
      path: `/en${page.path}`,
      description: `English API reference for ${page.title}. Model ID: ${page.modelId}. OpenAI-compatible endpoint: ${page.endpoint}.`,
    }
  })
  const blogPages = blogPosts.map(post => ({
    title: post.title,
    path: `/docs/blog/${post.slug}/`,
    description: post.description,
    category: post.category,
    date: post.date,
    lastmod: post.date || undefined,
    priority: '0.7',
  }))
  const englishBlogPages = blogPosts
    .filter(post => enMeta.has(post.slug))
    .map(post => {
      const en = enMeta.get(post.slug)
      return {
        title: en.title,
        path: `/en/docs/blog/${post.slug}/`,
        description: en.description,
        lastmod: post.date || undefined,
        priority: '0.7',
      }
    })
  const englishBlogRoutes = blogPages.map(page => normalizeRoute(`/en${page.path}`))
  const blogHubPage = {
    title: 'GPT88 技术博客',
    path: '/docs/blog/',
    description: '围绕模型接入、图片生成、API 集成与工程实践的实用文章。',
    priority: '0.8',
  }
  const englishBlogHubPage = {
    title: 'GPT88 Technical Blog',
    path: '/en/docs/blog/',
    description: 'Practical guides on AI model access, image generation, API integration, and engineering practice.',
    priority: '0.8',
  }
  const localizedBlogPages = localizedBlogPrefixes.flatMap(prefix => [
    {
      title: `${prefix === 'hi' ? 'GPT88 तकनीकी ब्लॉग' : prefix === 'bn' ? 'GPT88 প্রযুক্তি ব্লগ' : prefix === 'ur' ? 'GPT88 تکنیکی بلاگ' : prefix === 'ta' ? 'GPT88 தொழில்நுட்ப வலைப்பதிவு' : prefix === 'ne' ? 'GPT88 प्राविधिक ब्लग' : 'GPT88 තාක්ෂණික බ්ලොගය'}`,
      path: `/${prefix}/docs/blog/`,
      description: 'Practical guides on AI model access, image generation, API integration, and engineering practice.',
      priority: '0.6',
    },
    ...blogPosts.map(post => {
      const en = enMeta.get(post.slug)
      return {
        title: en?.title || post.title,
        path: `/${prefix}/docs/blog/${post.slug}/`,
        description: en?.description || post.description,
        lastmod: post.date || undefined,
        priority: '0.5',
      }
    }),
  ])
  const pages = [
    ...staticPages,
    ...digestPages,
    blogHubPage,
    ...blogPages,
    englishBlogHubPage,
    ...englishBlogPages,
    ...localizedBlogPages,
    ...modelPages,
    ...englishModelPages,
  ]
  const prerenderRoutes = [...new Set([
    ...pages.map(page => normalizeRoute(page.path)),
    ...docs.flatMap(page => [normalizeRoute(page.path), normalizeRoute(`/en${page.path}`)]),
    ...modelPages.flatMap(page => [normalizeRoute(page.path), normalizeRoute(`/en${page.path}`)]),
    ...blogPages.map(page => normalizeRoute(page.path)),
    ...englishBlogRoutes,
    ...localizedBlogPages.map(page => normalizeRoute(page.path)),
    ...digestPages.map(page => normalizeRoute(`/en${page.path}`)),
    ...localizedPages.map(page => normalizeRoute(page.path)),
  ])]

  await Promise.all([
    fs.writeFile(path.join(publicDir, 'robots.txt'), robotsTxt()),
    fs.writeFile(path.join(publicDir, 'sitemap.xml'), sitemapXml(pages)),
    fs.writeFile(path.join(publicDir, 'sitemap-pages.xml'), sitemapXml(pages)),
    fs.writeFile(path.join(publicDir, 'sitemap-index.xml'), sitemapIndexXml()),
    fs.writeFile(
      path.join(publicDir, 'prerender-routes.json'),
      `${JSON.stringify({ routes: prerenderRoutes }, null, 2)}\n`,
    ),
    fs.writeFile(path.join(publicDir, 'llms.txt'), llmsTxt(modelPages, englishModelPages, blogPages)),
    fs.writeFile(path.join(publicDir, 'llms-full.txt'), llmsFullTxt(modelPages, englishModelPages, blogPages)),
  ])

  console.log(`Generated SEO/GEO assets for ${pages.length} indexable URLs and ${prerenderRoutes.length} prerender routes at ${siteUrl}`)
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
