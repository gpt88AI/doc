/**
 * 模型导航数据源（主推模型 + subrouter 全量 catalog + 本地上新补丁）
 *
 * 数据源：
 * - 静态 JSON `public/marketplace-snapshot.json`，由 PM 在 2026-05-09 抓取
 *   subrouter.ai marketplace 接口并按 (canonical_name, category) 去重得到 239 条 catalog。
 * - 运行时**不**直接打 https://subrouter.ai/api/marketplace/models —— 该接口没有 CORS 头，
 *   浏览器侧会因 Same-Origin 报错；要更新数据需重新生成快照后落库。
 * - 快照位于 public/，Vite 构建期能直接 `import` JSON（tsconfig 已开启 resolveJsonModule）；
 *   产物会跟随 dist/assets/index-*.js 一起打包，无需 fetch。
 *
 * 主推顺序：
 *   gpt-6.3-astra → gpt-6.2-astra → gpt-6.2-sol → gpt-6-astra → gpt-6.1-sol → gpt-6-sol → gpt-6-luna → deepseek-v4-1-flash → kimi-k3.1-pro → glm-5.3-flash
 *   → gpt-image-2.6 系列 → gpt-image-2.5 系列 → grok-4.6 → gpt-5.6 系列 → claude-opus-5-5 → claude-fable-5 → Claude 4.x 系列
 *   → deepseek-v4-pro → deepseek-v4-flash → qwen3.8-max-preview → kimi-k3 → gemini-3.8-flash → claude-fable-5-1
 *
 * Catalog 处理：
 * - completion 7 条全部 canonical_name 与 chat 重名（snapshot 内同名条目分类为 chat 与 completion 两份），
 *   按 PM 决策"completion 暂归入 chat 待 human 确认"，本文件按 (canonical_name) 去重时优先保留 chat 那一份；
 *   没有 chat 同名兜底（理论上 snapshot 不会出现这种情况，做保险即可）。
 * - embedding 1 条（text-embedding-3-small）暂不展示（任务要求）。
 * - image / video / audio 全部保留。
 *
 * 为什么把"主推模型的能力/场景/中文 tagline"写在前端代码里，而不是放在 snapshot：
 * - snapshot 只有 vendors_count / descriptions_sample（vendor 卖点宣传，文案不一致），
 *   不能直接展示给开发者读者；
 * - 主推模型是人工运营展示位，由 human 决定中文文案；其他长尾模型一律标注「以控制台为准」，
 *   避免文档站说"我说能做 X"但实际后端没暴露的偏差。
 */

import snapshot from '../../public/marketplace-snapshot.json'
import type { Locale } from '../lib/locale'
import indexableEnglishModels from './indexableEnglishModels.json'

/* ──────────────────────────────────────────────────────────────────
 * 类型定义
 * ────────────────────────────────────────────────────────────────── */

export type ModelCategory = 'chat' | 'image' | 'video' | 'audio'

export type ModelEndpoint = {
  method: 'GET' | 'POST'
  path: string
}

export type ModelExample = {
  /** Tab 标题：cURL / Python / Node.js */
  label: string
  /** highlight 用的语言名 */
  lang: string
  code: string
}

export type ModelEntry = {
  /** URL 片段，canonical_name 中的 . 替换为 - 后得到 */
  slug: string
  /** 展示名 */
  name: string
  /** 调用 API 时 body.model 写的字符串；少数市场别名会保留官方大小写 */
  modelId: string
  /** Provider 推断结果，无法识别时显示 "未知" */
  provider: string
  /** 分类 */
  category: ModelCategory
  /** 是否置顶（来自 FEATURED_SLUGS） */
  featured: boolean
  /** 卡片用一句话；featured / 次主推模型用人工 tagline，长尾模型走模板兜底 */
  tagline: string
  /** 紧凑标签层：能力标签（主推 21 个有人工值；长尾通常为空） */
  capabilities: string[]
  /** 紧凑标签层：推荐场景（主推 21 个有人工值；长尾通常为空） */
  scenarios: string[]
  /**
   * 详细说明层（参考 apimart 详情页的信息架构心智，但不是字段数据源）：
   * - overview：这个模型是什么，适合什么方向
   * - whenToUse：更具体的任务类型
   * - integrationNotes：接入路径、工具风格、从哪个 endpoint 起步
   * - caveats：注意事项 / 以控制台为准的边界
   *
   * 这不是厂商官方白皮书，而是面向接入者的说明层；
   * 价格 / 限速 / SLA / 上下文等动态值仍以控制台为准，本文档不写死。
   */
  overview: string[]
  whenToUse: string[]
  integrationNotes: string[]
  caveats: string[]
  /** 该模型在 marketplace 上的上游 vendor 数量 */
  vendorsCount: number
  /** 该模型按分类映射的接口路径 */
  endpoint: ModelEndpoint
  /** 详情页"请求示例"——按 Tab 顺序展示 */
  examples: ModelExample[]
  /** 原始上游卖点样本，当前不直接渲染；保留供未来扩展（如 vendor 卖点区） */
  descriptionsSample: string[]
}

/* ──────────────────────────────────────────────────────────────────
 * FEATURED_DETAILS：人工运营的能力 / 场景 / tagline 字典
 *
 * Human msg-20260509-4q7t82：缺失字段网上查找；查不到回退占位
 * （ConsoleAuthoritativeNote 「以控制台为准」由 ModelDetailPage 渲染）。
 *
 * 范围演进：原本仅覆盖 FEATURED_SLUGS 的主推模型。本轮扩展到 22 条——
 * 在主推模型之外，把 marketplace vendors_count >= 4 的非主推 chat 模型
 * 也补上中文 capabilities / scenarios / tagline；运行时由 buildCatalog
 * 按 slug 查表（无论是否在 FEATURED_SLUGS 中），命中即采用人工文案，
 * 未命中（或字段为空）则在详情页回退「以控制台为准」占位。
 *
 * 重要约束：
 * - FEATURED_SLUGS 控制 ModelsPage 主推区块、首页精选模型卡
 * - 部分次主推模型只补字典数据，不进 FEATURED_SLUGS
 * - 任何无法在公开来源查到的字段填空数组，让 UI 回退「以控制台为准」
 *
 * 注意：FEATURED_SLUGS 是"已转 - 之后"的 slug；FEATURED_DETAILS key 与之对应。
 *       canonical_name 与 slug 的对应关系见每条上方注释。
 * ────────────────────────────────────────────────────────────────── */

export const FEATURED_SLUGS = [
  'gpt-6-3-astra',
  'gpt-6-2-astra',
  'gpt-6-2-sol',
  'gpt-6-astra',
  'gpt-6-1-sol',
  'gpt-6-1-terra',
  'gpt-6-sol',
  'gpt-6-luna',
  'deepseek-v4-1-flash',
  'kimi-k3-1-pro',
  'glm-5-3-flash',
  'gpt-image-2-6-sunburst',
  'gpt-image-2-6-flare',
  'gpt-image-2-5',
  'gpt-image-2-5-flare',
  'gpt-image-2-5-sunburst',
  'grok-4-6',
  'gpt-5-6-sol',
  'gpt-5-6-terra',
  'gpt-5-6-luna',
  'claude-opus-5-5',
  'claude-fable-5-2',
  'claude-fable-5',
  'claude-opus-4-8',
  'claude-opus-4-7',
  'claude-opus-4-6',
  'claude-sonnet-4-6',
  'claude-haiku-5-5',
  'claude-haiku-4-5-20251001',
  'deepseek-v4-pro',
  'deepseek-v4-flash',
  'qwen3-8-max-preview',
  'kimi-k3',
  'gemini-3-8-flash',
  'claude-fable-5-1',
] as const

type FeaturedDetail = {
  provider: string
  tagline: string
  capabilities: string[]
  scenarios: string[]
  /** 详细说明层：模型概览 */
  overview: string[]
  /** 详细说明层：更具体的适用任务 */
  whenToUse: string[]
  /** 详细说明层：接入说明（OpenAI / Claude 风格、endpoint、工具建议） */
  integrationNotes: string[]
  /** 详细说明层：使用提醒（preview / thinking / 以控制台为准 等） */
  caveats: string[]
}

const FEATURED_DETAILS: Record<string, FeaturedDetail> = {
  'gpt-6-3-astra': {
    provider: 'OpenAI',
    tagline: 'OpenAI GPT-6.3 Astra：面向编码、视觉设计与专业工作，支持原生音视频理解与持久模式。',
    capabilities: ['1.05M 上下文', '128K 输出', '原生音视频理解', '持久模式', '编码与视觉设计'],
    scenarios: ['复杂代码与迁移', '视觉设计与前端', '视频 / 动画制作', '金融与法律分析', '长周期 Agent'],
    overview: [
      'OpenAI 于 2026 年 12 月 11 日发布 GPT-6.3 Astra，API 模型 ID 为 gpt-6.3-astra。官方将其定位为当前最强的编码、视觉设计与分析模型，强调从设计概念到可运行软件、遵循项目规范并测试改动的能力。',
      '开发者模型页列出 1,050,000 tokens 上下文和 128,000 tokens 最大输出，输入支持文本、图像和音频，输出为文本；知识截止日期为 2026 年 5 月 18 日。标准价格为每百万输入 $8、缓存输入 $0.40、输出 $40；输入超过 272,000 tokens 时按长上下文档位计费。',
      'ChatGPT 与 Codex 侧还提供原生音视频理解和持久模式（persistent mode）。持久模式适合长时间自检、尝试多种方案的任务，但会消耗更多 tokens；API 侧目前为 beta，单请求最长 24 小时。',
      'GPT88 是否已开放该模型、使用哪条线路、如何计费，必须以当前控制台和 GET /v1/models 返回为准；本页不把 OpenAI 官方价格或产品可用性当作 GPT88 的承诺。',
    ],
    whenToUse: [
      '需要从设计稿或需求直接推进到可运行前端、应用或视觉方案时',
      '需要处理大型代码迁移、遵循项目规范并自行运行测试时',
      '需要理解音频、视频中的语音、音乐、环境声、动作和节奏时',
      '需要视频 / 动画、3D、金融分析或研究报告等长链路产出时',
      '准备与 GPT-6.2 Astra、Claude Fable 5.2 等模型做固定任务集对比时',
    ],
    integrationNotes: [
      '使用 GPT88 OpenAI 兼容 Base URL，并将请求体 model 设为 gpt-6.3-astra；发送业务流量前先调用 GET /v1/models 确认当前 API Key 可见。',
      '按纯文本 → 图像 / 音频输入 → streaming → tools → 长上下文 → 持久任务的顺序逐项验证；音频和视频能力在不同产品与接口中的支持范围不同，需要分别确认。',
      '对持久任务设置最大运行时长、token 预算、检查点和人工停止条件；不要把 24 小时上限当作默认运行时长。',
    ],
    caveats: [
      'OpenAI 官方价格、上下文和模态不等于 GPT88 路由的计费与能力；实际权限、价格、限速和可用性以 GPT88 控制台为准。',
      '开发者模型页的输入模态列出 text / image / audio；ChatGPT 与 Codex 宣称的音视频理解在 API 中的具体传法与限制，应以当前接口文档和实测为准。',
      '输入超过 272K tokens 会触发长上下文价格；持久模式消耗更多 tokens，且 API beta 有 24 小时单请求上限。',
      'OpenAI 发布页的自报基准不是独立复测，也不代表 GPT88 线路表现；上线前用固定任务集做质量、延迟、成本和稳定性验收。',
      '安全评估将网络安全列为 Critical，生物 / 化学与 AI 自我改进列为 High；高风险用途仍需人工审查。',
    ],
  },
  'gpt-6-2-astra': {
    provider: 'OpenAI',
    tagline: 'GPT-6.2 Astra 主推候选：面向高难度技术任务，先确认路由与规格再开展灰度评测。',
    capabilities: ['GPT-6.2 Astra', '高难度推理', '代码与 Agent 评测', '待核验'],
    scenarios: ['复杂代码库', '长链路 Agent', '研究分析', '质量优先灰度'],
    overview: [
      'GPT88 将 gpt-6.2-astra 作为本地主推候选补丁展示。截至 2026-11-12，OpenAI 官方开发者目录尚未列出 GPT-6.2 Astra 的对应模型页或参数说明；本条目不代表模型已经对所有 GPT88 账号开放。',
      '在确认真实路由前，不应为 GPT-6.2 Astra 填写上下文、价格、推理档位或 benchmark 数字。先用当前 API Key 调用 GET /v1/models，再与 GPT-6 Astra、GPT-6.1 Sol 使用相同任务集对照。',
      '本文档页提供接入占位和可复现的评测顺序；模型规格、权限、线路、限速和计费仍以 GPT88 控制台及实际 API 返回为准。',
    ],
    whenToUse: [
      '你需要提前验证 GPT-6.2 Astra 是否已经在当前账号或线路开放时',
      '准备把新模型与 GPT-6 Astra、GPT-6.1 Sol 做固定样本对比时',
      '需要评估复杂代码、工具调用、结构化输出和长链路 Agent 时',
      '可以保留已验证的回退模型并接受灰度测试时',
    ],
    integrationNotes: [
      '使用 GPT88 OpenAI 兼容 Base URL，并将请求体 model 设置为 gpt-6.2-astra；发送业务流量前先调用 GET /v1/models 确认该 ID 是否返回。',
      '按纯文本、结构化输出、streaming、tools、长上下文的顺序逐项验证；每一步记录成功率、延迟、错误类型和实际用量。',
      '对 Agent 任务固定工具 Schema、权限、初始上下文和验收条件，单独记录模型失败与 Harness / 工具失败。',
    ],
    caveats: [
      '截至 2026-11-12 尚未找到 OpenAI 官方 GPT-6.2 Astra 发布页、模型页或可复核的 benchmark；任何具体分数、价格和上下文数字都不应视为已证实信息。',
      '主推补丁不等于后端已开放。以当前 API Key 的 GET /v1/models、控制台权限和真实请求结果为准。',
      '在通过自己的质量、延迟、成本和稳定性门槛前，不要替换 GPT-6 Astra、GPT-6.1 Sol 或其他已验证生产路由。',
    ],
  },
  'gpt-6-2-sol': {
    provider: 'OpenAI',
    tagline: 'GPT-6.2 Sol 主推候选：先核验 GPT88 账号可见性，再用真实代码与工具任务评估。',
    capabilities: ['GPT-6.2 Sol', '代码任务评测', '工具调用评测', '待核验'],
    scenarios: ['代码修复', '结构化输出', '工具调用', '质量 / 成本灰度'],
    overview: [
      'GPT88 将 gpt-6.2-sol 作为本地主推候选补丁展示。截至 2026-11-12，OpenAI 官方开发者目录尚未列出 GPT-6.2 Sol 的对应模型页或参数说明；本条目不代表模型已经对所有 GPT88 账号开放。',
      '在确认真实路由前，不应为 GPT-6.2 Sol 填写上下文、价格、推理档位或 benchmark 数字。先用当前 API Key 调用 GET /v1/models，再与 GPT-6 Sol、GPT-6.1 Sol 使用相同任务集对照。',
      '模型规格、权限、线路、限速和计费仍以 GPT88 控制台及实际 API 返回为准。',
    ],
    whenToUse: [
      '你需要提前验证 GPT-6.2 Sol 是否已经在当前账号或线路开放时',
      '准备评估代码修复、工具调用、结构化输出和多步 Agent 时',
      '可以保留已验证的回退模型并接受灰度测试时',
    ],
    integrationNotes: [
      '使用 GPT88 OpenAI 兼容 Base URL，并将请求体 model 设置为 gpt-6.2-sol；发送业务流量前先调用 GET /v1/models 确认该 ID 是否返回。',
      '按纯文本、结构化输出、streaming、tools、长上下文的顺序逐项验证，记录成功率、延迟、错误类型和实际用量。',
    ],
    caveats: [
      '截至 2026-11-12 尚未找到 OpenAI 官方 GPT-6.2 Sol 发布页、模型页或可复核的 benchmark；任何具体分数、价格和上下文数字都不应视为已证实信息。',
      '主推补丁不等于后端已开放。以当前 API Key 的 GET /v1/models、控制台权限和真实请求结果为准。',
      '在通过自己的质量、延迟、成本和稳定性门槛前，不要替换 GPT-6 Sol、GPT-6.1 Sol 或其他已验证生产路由。',
    ],
  },
  'gpt-6-astra': {
    provider: 'OpenAI',
    tagline: 'GPT88 当前主推的 GPT-6 Astra，面向复杂推理、编码 Agent 与高价值生产工作流。',
    capabilities: ['GPT-6 Astra', '复杂推理', '代码与工具调用', '结构化输出', '长链路 Agent'],
    scenarios: ['复杂代码任务', '研究分析', '多轮 Agent', '高价值生产任务', '技术方案与审查'],
    overview: [
      'GPT-6 Astra 已加入 GPT88 主推模型首位，当前公开模型广场将其列在「PRO」GPT-Codex-PRO 分组，平台标记为 OpenAI。这个分组信息用于说明当前路由归属，不等同于模型能力承诺。',
      '从主推定位看，GPT-6 Astra 适合质量优先的复杂推理、代码理解与生成、技术研究、结构化输出和多步 Agent 任务。能力分析应关注它能否在较长链路中保持目标、正确使用工具并根据执行结果修正方案。',
      '模型详情页不固化上下文、限速、工具、视觉和价格等动态字段；实际开放范围以 GPT88 控制台和当前 API Key 的 GET /v1/models 返回结果为准。',
      '截至 2026-09-05，GPT88 已在公开模型广场返回 gpt-6-astra 条目，但站内没有可复核的官方第三方 Benchmark 分数。因此本页采用“能力假设 + 可复现实测方案”，不编造评测成绩。',
    ],
    whenToUse: [
      '需要处理复杂需求、技术方案、代码库和多轮推理时',
      '需要 Agent 连续调用工具、检查结果并推进多个阶段时',
      '需要高质量结构化输出、代码审查或研究分析时',
      '准备与 grok-4.6、gpt-5.6-sol、gpt-5.6-terra 做固定任务集灰度对比时',
      '任务价值较高、可以接受先做权限和稳定性验证时',
    ],
    integrationNotes: [
      'OpenAI 兼容客户端使用 GPT88 的 API Base URL，并将请求体 model 设置为 gpt-6-astra；具体 Base URL 以当前 GPT88 接入文档为准。',
      '首次接入先调用 GET /v1/models，确认 API Key 已开放 gpt-6-astra，再发送最小非流式请求。',
      '建议按“纯文本 → JSON / 结构化输出 → streaming → tools → 长上下文”的顺序逐项开启，每一步都记录成功率和错误类型。',
      '对于 Agent 任务，固定工具 Schema、权限、初始上下文和验收条件；不要把模型能力、Harness 能力和工具权限混在一起评价。',
    ],
    caveats: [
      'gpt-6-astra 已出现在当前公开模型广场，但不同 API Key 的权限、分组、额度、价格、限速和可用线路仍可能不同。',
      '目前没有站内可复核的官方 Benchmark 成绩；本文的能力标签是主推定位与评测设计，不是对所有任务的性能保证。',
      '未完成业务评测前，不建议直接替换生产默认模型；请保留已验证的备用路由并设置失败回退。',
      '高风险代码、数据库、支付、权限和生产操作仍需要独立审查、确定性测试和人工授权。',
    ],
  },
  'gpt-6-1-sol': {
    provider: 'OpenAI',
    tagline: 'GPT88 新增主推 GPT-6.1 Sol，官方定位为面向复杂工作，在能力与成本之间取得平衡。',
    capabilities: ['GPT-6.1 Sol', '复杂工作', '能力与成本平衡', '接近 Astra 的能力定位'],
    scenarios: ['复杂任务', '质量与成本对比', '固定任务集评测', '高价值工作流'],
    overview: [
      'OpenAI 模型目录将 GPT-6.1 Sol 定位为面向复杂工作的模型，推荐在智能水平与成本之间取得平衡，并称其以更低成本提供接近 Astra 的表现。这是厂商定位，不是独立基准测试结果或特定 GPT88 路由的性能保证。',
      '接入时可用代表性任务与 gpt-6-astra、gpt-6-sol 做固定样本对比，同时记录任务成功率、延迟和实际用量。',
      '模型详情页不固化上下文、限速、工具和价格等动态字段；实际开放范围以 GPT88 控制台和当前 API Key 的 GET /v1/models 返回结果为准。',
    ],
    whenToUse: [
      '处理复杂工作，同时需要评估能力与成本的平衡时',
      '准备与 gpt-6-astra、gpt-6-sol 或当前默认模型进行固定任务集对比时',
      '希望比较复杂任务上的输出质量、延迟和实际用量时',
      '先在可度量、可回退的工作流中验证新模型时',
    ],
    integrationNotes: [
      'OpenAI 兼容客户端使用 GPT88 的 API Base URL，并将请求体 model 设置为 gpt-6.1-sol。',
      '首次接入先调用 GET /v1/models，确认当前 API Key 已开放 gpt-6.1-sol，再发送最小非流式请求。',
      '建议使用固定提示词、样本和验收标准，对比成功率、延迟、错误类型与实际用量；具体 API 路径和参数支持以 GPT88 接入文档及实测为准。',
    ],
    caveats: [
      'OpenAI 对接近 Astra 表现和较低成本的描述属于厂商定位，不代表独立评测结论，也不保证 GPT88 各线路上的实际表现或费用。',
      '当前本地后端目录尚未完成同步；模型是否开放、价格、分组、额度、限速和可用线路以 GPT88 控制台及当前 API Key 为准。',
      '未完成业务评测前，不建议直接替换生产默认模型；请保留已验证的备用路由并设置失败回退。',
    ],
  },
  'gpt-6-1-terra': {
    provider: 'OpenAI',
    tagline: 'GPT-6.1 Terra 面向视觉推理、电脑操作与日常专业工作，兼顾速度和成本。',
    capabilities: ['视觉推理', '电脑操作', '图像理解', '代码与工具调用', '自然写作'],
    scenarios: ['读图与技术图纸分析', '桌面应用自动化', '图像与目录匹配', '日常写作和编辑', '中高频专业任务'],
    overview: [
      'OpenAI 将 GPT-6.1 Terra 定位为快速、高效的专业工作模型，侧重视觉推理、精确电脑操作和清晰自然的写作。官方举例包括将商品图与目录条目匹配、理解技术图纸、操作应用界面，以及起草和修改文本。',
      'OpenAI API 文档列出 1.05M 上下文、128K 最大输出、图像输入、文本输入与输出，并支持从 none 到 max 的 reasoning effort。官方标准 API 价格为每百万输入 token $1、输出 token $5；GPT88 价格和可用规格以控制台为准。',
      'OpenAI 发布说明称，在其 Agents’ Last Exam 中，medium reasoning effort 下的电脑操作成绩比 GPT-5.6 Terra 高 15 个百分点，成本约为三分之一；Terminal-Bench 4.0 在 max effort 下报告 50.3%。这些是厂商公布的评测结果，不代表独立评测或 GPT88 路由表现。',
    ],
    whenToUse: [
      '需要理解图片、产品照片、界面或技术图纸时',
      '需要在桌面或应用界面中完成多步操作时',
      '处理日常专业工作、文本起草和编辑时',
      '希望在视觉和电脑操作任务中评估质量、速度与成本平衡时',
    ],
    integrationNotes: [
      '使用 GPT88 OpenAI 兼容 API，并将请求体 model 设置为 gpt-6.1-terra。',
      'OpenAI 文档列出 /v1/responses 与 /v1/chat/completions；工具调用需使用 Responses API。GPT88 是否开放相同端点、工具和参数，以当前控制台及 API Key 实测为准。',
      'OpenAI API 支持的 reasoning.effort 为 none、low、medium、high、xhigh、max；先通过 GPT88 控制台或最小请求确认具体路由支持情况。',
    ],
    caveats: [
      '价格 $1/$5 每百万 token 是 OpenAI 官方标准 API 价格，不是 GPT88 报价；GPT88 的计费方式、权限、额度、限速和可用线路以控制台为准。',
      '公开 benchmark 数值来自 OpenAI 自行评测，不应视为独立对比结论，也不保证在 GPT88 路由、不同提示词或工具环境中复现。',
      '模型权限、分组、额度、价格、限速和可用线路可能因 API Key 而异。',
    ],
  },
  'gpt-6-sol': {
    provider: 'OpenAI',
    tagline: 'GPT88 新上线的 GPT-6 Sol，面向复杂编码、深度推理和长链路 Agent 工作流。',
    capabilities: ['GPT-6 Sol', '复杂推理', '代码与工具调用', 'Agent 工作流', '长链路执行'],
    scenarios: ['复杂代码任务', '代码审查', '研究分析', '多轮 Agent', '高价值生产任务'],
    overview: [
      'GPT-6 Sol 是 OpenAI 最新 GPT-6 家族中的复杂工作路线，适合需要较深推理、代码理解、工具调用和多阶段执行的任务。',
      'GPT88 将 GPT-6 Sol 加入主推模型位，方便开发者把复杂编码、研究分析和 Agent 工作流纳入同一套 OpenAI 兼容接入流程。',
      '模型详情页不固化上下文、限速、工具、视觉和价格等动态字段；实际开放范围以 GPT88 控制台和当前 API Key 的 GET /v1/models 返回结果为准。',
    ],
    whenToUse: [
      '需要复杂代码生成、重构、调试和代码审查时',
      '需要 Agent 连续调用工具、检查结果并推进多个阶段时',
      '需要研究分析、技术方案和高质量结构化输出时',
      '准备与 gpt-6-astra、gpt-6-luna 或其他已验证模型做固定任务集对比时',
      '高价值任务可以接受先验证权限、稳定性、延迟和实际用量时',
    ],
    integrationNotes: [
      'OpenAI 兼容客户端使用 GPT88 的 API Base URL，并将请求体 model 设置为 gpt-6-sol。',
      '首次接入先调用 GET /v1/models，确认当前 API Key 已开放 gpt-6-sol，再发送最小非流式请求。',
      '建议按“纯文本 → JSON / 结构化输出 → streaming → tools → 长上下文”的顺序逐项开启，并记录成功率和错误类型。',
      '对于 Agent 任务，固定工具 Schema、权限、初始上下文和验收条件；不要把模型能力、Harness 能力和工具权限混在一起评价。',
    ],
    caveats: [
      'gpt-6-sol 是新上线模型，当前本地后端目录尚未完成同步；模型是否开放、价格、分组、额度、限速和可用线路以 GPT88 控制台及当前 API Key 为准。',
      '未完成业务评测前，不建议直接替换生产默认模型；请保留已验证的备用路由并设置失败回退。',
      '高风险代码、数据库、支付、权限和生产操作仍需要独立审查、确定性测试和人工授权。',
    ],
  },
  'gpt-6-luna': {
    provider: 'OpenAI',
    tagline: 'GPT88 新上线的 GPT-6 Luna，面向高频、聚焦和成本敏感的日常模型调用。',
    capabilities: ['GPT-6 Luna', '快速响应', '聚焦任务', '高频调用', 'Agent 子任务'],
    scenarios: ['高频对话', '分类与抽取', '轻量代码辅助', '内容改写', 'Agent 子任务'],
    overview: [
      'GPT-6 Luna 是 OpenAI 最新 GPT-6 家族中的轻量工作路线，适合边界清晰、调用频率高、需要控制延迟和成本的任务。',
      '它适合放在日常对话、分类抽取、内容处理和 Agent 的边界清晰子步骤中；复杂推理和长链路执行应与 GPT-6 Astra 或 GPT-6 Sol 做对比。',
      '模型详情页不固化上下文、限速、工具、视觉和价格等动态字段；实际开放范围以 GPT88 控制台和当前 API Key 的 GET /v1/models 返回结果为准。',
    ],
    whenToUse: [
      '需要高频、低延迟的日常对话或客服请求时',
      '需要分类、抽取、改写、路由和摘要等边界清晰的文本任务时',
      '需要把轻量代码辅助或内容预处理放入 Agent 子步骤时',
      '需要在质量、延迟和成本之间做业务级平衡时',
      '准备与 gpt-6-astra、gpt-6-sol 或现有默认模型做固定任务集对比时',
    ],
    integrationNotes: [
      'OpenAI 兼容客户端使用 GPT88 的 API Base URL，并将请求体 model 设置为 gpt-6-luna。',
      '首次接入先调用 GET /v1/models，确认当前 API Key 已开放 gpt-6-luna，再发送最小非流式请求。',
      '建议先验证非流式和 streaming，再按实际需要开启结构化输出、工具调用和批量任务。',
      '记录首 token 延迟、端到端耗时、成功率、重试次数和实际用量，不要仅凭模型名称推断成本或速度。',
    ],
    caveats: [
      'gpt-6-luna 是新上线模型，当前本地后端目录尚未完成同步；模型是否开放、价格、分组、额度、限速和可用线路以 GPT88 控制台及当前 API Key 为准。',
      'Luna 的轻量定位不代表所有提示词、并发和线路下都一定更快或更便宜，应使用真实业务样本实测。',
      '新模型上线后可能存在响应行为或参数支持变化，建议先灰度，不要未经验证替换全部生产流量。',
      '涉及支付、权限、生产写入和高风险内容时，仍需要独立校验、权限隔离和人工授权。',
    ],
  },
  'deepseek-v4-1-flash': {
    provider: 'DeepSeek',
    tagline: 'DeepSeek V4.1 Flash，面向高频对话、代码辅助与 Agent 子任务的速度优先主推模型。',
    capabilities: ['低延迟', '中英双语', '代码辅助', '流式响应', '工具调用'],
    scenarios: ['高频对话', '客服与工单', '代码补全', 'Agent 子任务', '批量内容处理'],
    overview: [
      'DeepSeek V4.1 Flash 是 GPT88 新增的 DeepSeek 主推模型，定位为速度、吞吐与日常任务效率优先的 Flash 路线。',
      '它适合高频对话、代码辅助、分类抽取、内容处理和 Agent 中的边界清晰子任务；需要更深层推理或复杂长文档时，应与 DeepSeek V4 Pro 或其他高能力模型做对比。',
      '这是 GPT88 的目录与路由说明，不固化上下文、价格、限速、工具支持或 SLA 等动态信息；实际可用范围以控制台和当前 API Key 的 GET /v1/models 返回为准。',
    ],
    whenToUse: [
      '需要低延迟、高吞吐的高频对话或客服请求时',
      '需要代码补全、解释、轻量审查和开发辅助时',
      '需要把分类、抽取、改写、路由等任务放入 Agent 子步骤时',
      '需要处理中英双语内容或批量文本任务时',
      '需要在 DeepSeek V4.1 Flash 与 V4 Pro、现有默认模型之间做固定样本对比时',
    ],
    integrationNotes: [
      '使用 GPT88 OpenAI 兼容 Base URL https://api.gpt88.cc，并将请求体 model 设置为 deepseek-v4.1-flash。',
      '首次接入先调用 GET /v1/models，确认当前 API Key 已开放该模型，再发送最小的 POST /v1/chat/completions 请求。',
      '建议依次验证非流式、streaming、工具调用、超时与重试；记录首 token 延迟、端到端耗时、成功率和实际用量。',
      '复杂代码、长文档和高风险决策不要仅依赖 Flash 路线；可设置 DeepSeek V4 Pro 或已验证模型作为升级与回退路径。',
    ],
    caveats: [
      '“Flash”描述的是速度优先定位，不代表每个提示词、尺寸、并发或线路下都一定更快；应使用真实业务样本实测。',
      '模型是否开放、价格、上下文、限速、线路、工具和最终扣费以 GPT88 控制台及当前 API Key 为准。',
      '新模型上线后可能存在响应行为或参数支持变化，建议先灰度，不要未经验证替换全部生产流量。',
      '涉及支付、权限、生产写入和高风险内容时，仍需要独立校验、权限隔离和人工授权。',
    ],
  },
  'gpt-image-2-5': {
    provider: 'OpenAI',
    tagline: 'ChatGPT Images 2.5 图像模型，GPT88 已同步上线，当前宣传价每张 0.08 元。',
    capabilities: ['ChatGPT Images 2.5', '细节增强', '精准编辑', '更快生成', '文生图与图像编辑'],
    scenarios: ['海报与营销素材', '产品图生成', '人物与场景创作', '参考图编辑', '社交媒体配图'],
    overview: [
      'ChatGPT Images 2.5 是 GPT88 新增的 OpenAI 图像生成路线，面向更清晰的细节、更精准的编辑和更快的生成体验。',
      '用户提供的上新信息称，图像生成延迟相较 2.0 最高降低 50%；这是当前上新宣传口径，实际延迟仍会受图片尺寸、质量档位、提示词复杂度、并发和上游线路影响。',
      'GPT88 当前同步上线价按每张 0.08 元展示；计费方式、适用尺寸、账号权限、活动有效期和最终扣费应以 GPT88 控制台与用量记录为准。',
      '模型 ID 使用 gpt-image-2.5。由于该模型是在公开快照之外新增的本地目录补丁，调用前仍应使用当前 API Key 查询 GET /v1/models 或在控制台确认开放状态。',
    ],
    whenToUse: [
      '需要比 ChatGPT Images 2.0 更清晰的主体细节和纹理表现时',
      '需要对人物、产品、场景或局部区域进行更精确编辑时',
      '需要更快生成海报、电商素材、社交媒体配图和概念图时',
      '需要将 OpenAI 图片能力接入 GPT88 统一图片 API 或自研工作流时',
      '需要在 2.0 与 2.5 之间做质量、延迟和单位图片成本对比时',
    ],
    integrationNotes: [
      'OpenAI 兼容图片请求使用图片与多媒体 Base URL https://img.gpt88.cc，端点为 POST /v1/images/generations。',
      '请求体中的 model 使用 gpt-image-2.5；不要把 ChatGPT Images 2.5 这个展示名称直接填进 model 字段。',
      '首次接入先发送最小文生图请求，确认响应结构和图片保存流程，再增加 quality、size、图像编辑和批量任务。',
      '建议记录 request ID、生成耗时、图片尺寸、成功率和实际扣费；不要仅用前端等待时间判断模型延迟。',
    ],
    caveats: [
      '“最高降低 50%”是上新宣传中的峰值表述，不代表每个请求都能获得 50% 的延迟下降；请用自己的固定提示词和尺寸做对比测试。',
      '每张 0.08 元是当前 GPT88 上新宣传价，不应视为永久价格、所有尺寸统一价格或所有账号都必然可用的计费承诺。',
      '模型是否开放、支持哪些尺寸和质量参数、图像编辑是否可用，以 GPT88 控制台和当前 API Key 的 GET /v1/models 结果为准。',
      '不要把 API Key 放入浏览器或公开前端；图片编辑涉及用户上传内容时，还需要单独处理隐私、授权、保存和删除策略。',
    ],
  },
  'gpt-image-2-5-flare': {
    provider: 'OpenAI',
    tagline: 'GPT-Image-2.5 Flare：速度优先，适合日常出图、SNS、网页素材和批量生成。',
    capabilities: ['GPT-Image-2.5 Flare', '速度优先', '日常文生图', 'SNS 配图', '批量生成'],
    scenarios: ['社交媒体配图', '网页素材', '日常内容创作', '批量缩略图', '快速概念草图'],
    overview: [
      'GPT-Image-2.5 Flare 是 ChatGPT Images 2.5 的速度优先变体，适合需要快速出图、频繁试稿或批量生成的工作流。',
      '它更适合作为日常生产和素材探索的默认选择：先快速得到多个方向，再把最终版本交给精度优先的 Sunburst 处理。',
      'Flare 的实际速度、尺寸支持、编辑能力和可用额度，仍取决于 GPT88 当前路由、API Key 权限、请求参数和并发情况。',
    ],
    whenToUse: [
      '需要快速生成社交媒体、SNS 或网页配图时',
      '需要批量创建缩略图、候选图或内容素材时',
      '需要快速试验多个提示词和视觉方向时',
      '对极致细节要求不高，但更关注响应速度和迭代次数时',
    ],
    integrationNotes: [
      '图片接口使用 https://img.gpt88.cc/v1/images/generations。',
      '请求体中的 model 建议填写 gpt-image-2.5-flare；如果当前 API Key 尚未开放该 ID，请以 GET /v1/models 返回值为准。',
      '批量任务建议限制并发、记录 request ID 和单张耗时，并对失败请求使用指数退避重试。',
    ],
    caveats: [
      '“速度优先”是产品定位，不代表每个请求都一定快于其他变体；请用固定提示词、尺寸和并发做实测。',
      'Flare 适合快速出图，不建议未经检查就直接用于高价值广告或最终交付素材。',
      '价格、尺寸、质量档位和编辑能力以 GPT88 控制台及当前 API Key 的模型列表为准。',
    ],
  },
  'gpt-image-2-5-sunburst': {
    provider: 'OpenAI',
    tagline: 'GPT-Image-2.5 Sunburst：精度优先，适合广告图、产品图、复杂编辑和最终交付。',
    capabilities: ['GPT-Image-2.5 Sunburst', '精度优先', '广告级素材', '产品图', '复杂图像编辑'],
    scenarios: ['广告创意图', '电商产品图', '品牌视觉素材', '复杂参考图编辑', '最终交付图片'],
    overview: [
      'GPT-Image-2.5 Sunburst 是 ChatGPT Images 2.5 的精度优先变体，面向广告图、产品图、复杂编辑和最终交付场景。',
      '它更适合在 Flare 完成方向探索后，用于处理主体细节、材质、构图和局部编辑要求更高的版本。',
      'Sunburst 的实际质量、生成时间、尺寸支持、编辑能力和可用额度，仍取决于 GPT88 当前路由、API Key 权限和请求参数。',
    ],
    whenToUse: [
      '需要广告图、产品图或品牌视觉素材时',
      '需要处理复杂参考图、局部修改或多轮编辑时',
      '需要更重视细节、材质、构图和成片一致性时',
      '需要生成用于客户确认、发布或最终交付的图片时',
    ],
    integrationNotes: [
      '图片接口使用 https://img.gpt88.cc/v1/images/generations。',
      '请求体中的 model 建议填写 gpt-image-2.5-sunburst；如果当前 API Key 尚未开放该 ID，请以 GET /v1/models 返回值为准。',
      '最终交付前应保存原始提示词、参考图版本、尺寸、请求 ID 和实际扣费，便于复现与审稿。',
    ],
    caveats: [
      '“精度优先”是产品定位，不代表所有提示词、尺寸或编辑任务都能获得相同质量提升；请使用业务样例评测。',
      '复杂编辑仍可能出现局部细节、文字、手部或品牌元素偏差，交付前必须人工检查。',
      '价格、尺寸、质量档位和编辑能力以 GPT88 控制台及当前 API Key 的模型列表为准。',
    ],
  },
  'gpt-image-2-6-sunburst': {
    provider: 'OpenAI',
    tagline: 'GPT-Image-2.6 Sunburst：精度优先的图像生成与编辑主推模型。',
    capabilities: ['GPT-Image-2.6 Sunburst', '高细节生成', '多轮编辑一致性', '复杂构图', 'SVG 与 GIF 输出'],
    scenarios: ['广告与品牌视觉', '电商产品图', '复杂参考图编辑', '多轮创意迭代', '高质量最终交付'],
    overview: [
      'GPT-Image-2.6 Sunburst 是 OpenAI Images 2.6 API 的精度优先变体，面向详细视觉工作、复杂构图和多轮图像编辑。',
      'OpenAI 官方资料说明，Images 2.6 在 ChatGPT、Codex 和 API 中提供更快的生成、更强的编辑控制与更稳定的角色、产品和品牌细节；API 中的 Sunburst 适合质量设为 medium 或 high 的精细工作。',
      'API 正式模型 ID 是 gpt-image-2.6-sunburst；gpt-image-2.6 是系列名称，不是当前文档列出的可直接调用 ID。',
    ],
    whenToUse: [
      '需要广告、品牌、电商产品图或复杂视觉交付时',
      '需要多轮编辑后保持角色、产品和品牌细节一致时',
      '需要复杂布局、密集文字或多个对象之间的关系更稳定时',
      '需要使用 markup-guided edit、SVG 或 animated GIF 输出时',
    ],
    integrationNotes: [
      '使用 GPT88 图片 Base URL https://img.gpt88.cc，端点为 POST /v1/images/generations；请求体 model 使用 gpt-image-2.6-sunburst。',
      '先调用 GET /v1/models 确认当前 API Key 已开放该 ID，再逐步加入 quality、complexity、图像编辑和批量任务。',
      'complexity 支持 low、medium、high，用于控制规划程度；quality 控制渲染质量，两者应分别记录。',
      '建议记录 request ID、复杂度、质量、尺寸、生成耗时、编辑轮次、失败率和实际扣费，形成自己的回归样本。',
    ],
    caveats: [
      'OpenAI 官方定位与示例不等于 GPT88 的可用性、价格、额度或 SLA；以控制台和当前 API 响应为准。',
      '更高 complexity 可能增加延迟，也可能引入不必要的画面变化；局部编辑应先用 low，再按任务增加。',
      '复杂文字、手部、品牌标识和多轮一致性仍需人工验收，不能只凭模型名称承诺最终质量。',
      '生成用户图片时应处理隐私、授权、保存期限、删除策略和稳定的隐私保护 safety_identifier。',
    ],
  },
  'gpt-image-2-6-flare': {
    provider: 'OpenAI',
    tagline: 'GPT-Image-2.6 Flare：速度优先，适合快速试稿和批量创意迭代。',
    capabilities: ['GPT-Image-2.6 Flare', '快速迭代', '低复杂度编辑', '海报与产品布局', 'SVG 与 GIF 输出'],
    scenarios: ['快速试稿', '社交媒体素材', '批量方向探索', '低复杂度编辑', '动图草稿'],
    overview: [
      'GPT-Image-2.6 Flare 是 OpenAI Images 2.6 API 的速度优先变体，适合快速试验提示词、布局和编辑方向。',
      '官方发布说明称，在低质量设置下 Flare 可在约 6 秒内生成图片；这是官方示例定位，不是所有 GPT88 请求、尺寸、线路和并发下的 SLA。',
      'API 正式模型 ID 是 gpt-image-2.6-flare；它适合先探索方向，再把关键成片交给 Sunburst 复核或精修。',
    ],
    whenToUse: [
      '需要快速生成多个构图或社交媒体候选时',
      '需要批量探索海报、产品图和网页素材方向时',
      '需要低复杂度局部编辑或动图草稿时',
      '希望先用较短反馈周期筛掉不合适的提示词时',
    ],
    integrationNotes: [
      '使用 https://img.gpt88.cc/v1/images/generations，并将 model 设置为 gpt-image-2.6-flare。',
      '固定提示词、尺寸、quality 和 complexity 后再比较吞吐、成功率和返工量；不要只比较一次响应时间。',
      '批量任务限制并发并使用指数退避；关键素材进入发布前交给人工或 Sunburst 复核。',
    ],
    caveats: [
      '低延迟定位不等于所有任务都比 Sunburst 快，也不代表低质量草稿可直接用于最终交付。',
      '图片价格、额度、尺寸、格式和账号权限以 GPT88 控制台、GET /v1/models 和用量记录为准。',
      '不要把 API Key 放在浏览器或公开前端；批量生成要有成本上限和失败任务清理策略。',
    ],
  },
  'grok-4-6': {
    provider: 'xAI',
    tagline: '面向编码 Agent、Bug 定位与长程工具工作流的 GPT88 主推模型。',
    capabilities: ['编码 Agent', 'Bug 定位', '长程执行', '交互与视觉任务'],
    scenarios: ['代码库分析', '终端工具调用', '复杂问题排查', '前端与交互原型'],
    overview: [
      'Grok 4.6 是 GPT88 当前主推的 Grok 系列模型，重点面向编码、Bug 定位、长程 Agent 和复杂工具工作流。',
      '站内评测整理记录了 Artificial Analysis Intelligence Index 61 分、Terminal-Bench v2.1 88.4% 和 GDPval-AA v2 Elo 1753；这些数字属于 2026-08-13 的第三方笔记记录，不是 GPT88 官方性能承诺。',
      '如果任务需要模型持续执行命令、检查结果、修复问题并推进多个阶段，优先把 Grok 4.6 放进候选评测集。',
    ],
    whenToUse: [
      '代码库分析、Bug 定位、测试修复和多文件工程任务',
      '需要多轮工具调用、终端操作和失败恢复的长程 Agent 工作流',
      '交互式网页、视觉原型和需要较强执行野心的前端任务',
      '将 DeepSeek V4 Pro 的低成本路线与 Grok 4.6 的执行质量做 A/B 对比',
    ],
    integrationNotes: [
      '使用 GPT88 Base URL https://api.gpt88.cc，并在 OpenAI 兼容请求中将 model 设置为 grok-4.6。',
      '先调用 GET /v1/models 确认当前 API Key 已开放 grok-4.6，再逐步加入工具、长上下文和流式输出。',
      '建议固定同一批代码库、提示词、工具权限和验收标准，记录成功率、端到端耗时、返工量与实际扣费。',
      '如果客户端的模型选择器没有 Grok 4.6，优先使用自定义模型 ID 的 OpenAI 兼容配置验证请求。',
    ],
    caveats: [
      '模型可用性、价格、上下文限制、速率限制、线路和工具支持以 GPT88 当前控制台为准。',
      '公开评测分数受模型版本、提示词、工具权限、超时阈值和评分实现影响，不应直接等同于你的业务成功率。',
      '长程 Agent 仍需要代码审查、权限隔离、测试、日志和人工验收；“能跑通”不等于可以直接上线。',
      '上线前建议灰度运行，并保留一个已验证的备用模型路由。',
    ],
  },
  // slug=nanobanana2 ←→ modelId=NanoBanana2
  // gpt88.cc 平台别名，对应 Google Gemini 图片模型能力。
  nanobanana2: {
    provider: 'Google',
    tagline: 'Google Gemini 图片生成入口，走 generateContent，并支持比例与清晰度控制。',
    capabilities: ['Google Gemini', '文生图', '图生图', '4K 输出'],
    scenarios: ['视觉素材生成', '图像编辑', '产品概念图', '社媒配图'],
    overview: [
      'NanoBanana2 是 gpt88.cc 控制台里的平台别名，实际按 Google Gemini 图片生成接口调用。',
      '请求体使用 Gemini 官方 generateContent 结构，文字提示放在 contents[].parts[].text，参考图可用 fileData 或 inlineData，返回图片通常在 candidates[].content.parts[].inlineData.data 中。',
    ],
    whenToUse: [
      '需要快速生成海报、电商图、概念图、社媒配图等视觉素材时',
      '需要通过 fileData.fileUri 传参考图做图生图或局部风格迁移时',
      '希望按 Google 官方图片接口调用，并保持和 Gemini 文档一致时',
      '需要用比例 + 清晰度组合控制输出时',
    ],
    integrationNotes: [
      '如果使用 Google 官方模型 ID，优先参考 Gemini 官方命名，例如 gemini-3.1-flash-image。',
      '如果使用 gpt88.cc 平台别名 NanoBanana2，保留平台控制台里的模型名，但接口仍然按 Gemini generateContent 形态组织。',
      '请求时优先使用图片与多媒体 Base URL https://img.gpt88.cc；如果 Authorization: Bearer 不被接受，可改用 x-goog-api-key。',
    ],
    caveats: [
      'Gemini 图片接口里，比例值和像素尺寸不要混用；比例用 1:1、16:9、9:16、4:3、3:4、auto，清晰度用 1K、2K、4K。',
      '参考图需要是服务端可访问的 URL 或可解析的 inlineData；图生图失败时先检查可达性与 mimeType。',
      '价格、限速、可用线路与返回格式以 gpt88.cc 控制台当前配置为准。',
    ],
  },

  // ── 主推模型（FEATURED_SLUGS 决定置顶顺序） ──────────────────────
  // 来源：OpenAI 官方 X 帖 https://x.com/OpenAI/status/2070555272230384038?s=20
  // 于 2026-06-27（北京时间）指向 GPT-5.6 limited preview 相关公告。公开评论区
  // 在当前环境无法稳定抓取逐条原文，因此本页只总结可验证的公告信息与常见关注点；
  // 价格、权限、上下文、限速和是否开放以 gpt88.cc 控制台为准。
  // slug=gpt-5-6-sol ←→ modelId=gpt-5.6-sol
  'gpt-5-6-sol': {
    provider: 'OpenAI',
    tagline: 'OpenAI GPT-5.6 预览系列最高档，面向最复杂推理、多工具 Agent 与高价值生产任务。',
    capabilities: ['GPT-5.6 preview', '复杂推理', 'tool use', '多模态'],
    scenarios: ['高难度 Agent', '复杂代码任务', '研究分析', '长链路自动化'],
    overview: [
      'GPT-5.6 Sol 是 OpenAI GPT-5.6 预览系列中的最高能力档。用户提供的 OpenAI 官方 X 帖发布于 2026-06-27 北京时间，指向 GPT-5.6 preview 相关上新信息。',
      'Sol 适合作为质量优先的 OpenAI 路线模型，用于复杂推理、长链路 Agent、代码与研究类任务。实际开放范围、上下文、价格和限速以 gpt88.cc 控制台为准。',
      '由于 X 评论区在当前环境无法稳定公开抓取逐条内容，文档不把评论写成确定原文；从公告语境看，用户关注点主要集中在能力分档、可用权限、成本、速度和 API 兼容性。',
    ],
    whenToUse: [
      '需要最高质量输出，而不是最低延迟或最低成本时',
      '需要模型处理多步规划、复杂代码库、长文档研究或多工具 Agent 任务时',
      '需要把 OpenAI 系列的新预览能力接入现有 SDK、Cursor、Codex CLI 或自研 Agent 时',
      '需要先用少量高价值任务验证 GPT-5.6 系列能力上限时',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可使用 https://api.gpt88.cc，并把请求体 model 设置为 gpt-5.6-sol。',
      '建议先调用 GET /v1/models 或在控制台确认账号已开放该模型，再把生产流量切入。',
      '如果已有 gpt-5.5 或 gpt-5.4 链路，先用同一批评测样本灰度对比质量、速度和费用，再决定是否替换默认模型。',
      '对于 Agent 工作流，先从非流式最小请求验证连通性，再逐步开启 streaming、tools、JSON 输出和多轮上下文。',
    ],
    caveats: [
      '该模型按 OpenAI 新模型上新口径整理，具体权限、价格、上下文、限速、视觉和工具能力以 gpt88.cc 控制台实时配置为准。',
      'preview 模型可能存在行为、可用性或参数支持变化，不建议未经灰度直接替换所有生产默认模型。',
      '如果任务是高频短请求、分类、摘要或路由，Terra、Luna、mini 类模型通常更适合做成本控制。',
      'X 评论区无法稳定公开抓取时，不应把第三方评论截图或转述当作官方能力承诺。',
    ],
  },
  // slug=gpt-5-6-terra ←→ modelId=gpt-5.6-terra
  'gpt-5-6-terra': {
    provider: 'OpenAI',
    tagline: 'GPT-5.6 预览系列主力档，平衡质量、速度与成本，适合作为业务默认候选。',
    capabilities: ['GPT-5.6 preview', 'function calling', 'JSON Mode', '流式响应'],
    scenarios: ['产品默认模型', 'SaaS 集成', '工作流自动化', '多轮助手'],
    overview: [
      'GPT-5.6 Terra 可作为 GPT-5.6 预览系列的主力平衡档理解：比最高档更适合常规业务落地，同时保留 GPT-5.6 系列的新能力方向。',
      '它适合产品化接入、SaaS 助手、内部工作流和多轮对话场景。实际能力边界、参数支持和费用仍以控制台为准。',
      '围绕 OpenAI 官方 X 帖的公开讨论焦点，通常会落在“默认该选 Sol 还是 Terra”“成本能否接受”“是否适合生产灰度”这些问题上。',
    ],
    whenToUse: [
      '需要比轻量模型更强的推理和稳定性，但不希望每个请求都使用最高档模型时',
      '需要 OpenAI 兼容 SDK、工具调用、结构化输出和流式响应的常规业务场景时',
      '需要作为客服、知识库、业务助手、内容生成或内部 Agent 的默认候选时',
      '希望先体验 GPT-5.6 系列，同时控制单次调用成本和延迟时',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可使用 https://api.gpt88.cc，并把请求体 model 设置为 gpt-5.6-terra。',
      '建议把 Terra 作为默认候选，把 Sol 作为复杂任务升级路径，把 Luna 作为高频轻量任务路径。',
      '如果接入 Cursor、OpenCode、Codex CLI、ChatBox 或自研服务，配置方式与其他 GPT 模型一致，只需替换 model。',
      '生产接入前建议准备一组固定评测样本，比较 gpt-5.6-terra、gpt-5.5、gpt-5.4 的质量和成本。',
    ],
    caveats: [
      '该模型属于新上 preview 口径，参数、权限和价格可能随平台配置变化。',
      '不要只根据模型名决定路由；应该按任务复杂度、失败成本、延迟和预算做分层。',
      '如果遇到工具调用或 JSON 输出不稳定，先缩小 prompt、减少工具数量，再考虑升级到 Sol。',
    ],
  },
  // slug=gpt-5-6-luna ←→ modelId=gpt-5.6-luna
  'gpt-5-6-luna': {
    provider: 'OpenAI',
    tagline: 'GPT-5.6 预览系列轻量档，适合高频短请求、预处理、分类和 Agent 子任务。',
    capabilities: ['GPT-5.6 preview', '低延迟', '高吞吐', 'function calling'],
    scenarios: ['批量分类', '日志摘要', 'Agent 子任务', '内容初筛'],
    overview: [
      'GPT-5.6 Luna 可作为 GPT-5.6 预览系列的轻量档理解，适合高频、短上下文、低延迟和成本敏感任务。',
      '它不应该被当作所有复杂任务的默认替代品，更适合放在任务路由、预处理、摘要、分类、初筛和 Agent 子步骤里。',
      '从 OpenAI 官方 X 帖下的常见讨论方向看，轻量档用户通常更关心吞吐、价格、延迟和是否能承接批量自动化任务。',
    ],
    whenToUse: [
      '大量短文本分类、标签生成、摘要、格式清洗和低风险内容生成',
      'Agent 工作流中的子任务，例如先判断意图、选择工具、抽取字段或生成中间计划',
      '需要较低延迟的用户交互，且单次错误成本可控时',
      '需要和 Terra / Sol 组成分层路由，把复杂任务再升级到更高档模型时',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可使用 https://api.gpt88.cc，并把请求体 model 设置为 gpt-5.6-luna。',
      '建议在路由层设置升级策略：Luna 处理简单任务，遇到长上下文、复杂推理或高价值输出时切到 Terra 或 Sol。',
      '批量任务上线前先压测并发、超时和重试策略，避免把失败重试成本放大。',
    ],
    caveats: [
      '轻量档更适合高频任务，不适合作为复杂研究、重要代码修改或高风险决策的唯一模型。',
      '实际上下文、限速、工具能力和价格以控制台为准。',
      '如果输出质量不稳定，先检查 prompt 是否过长、任务是否超出轻量模型定位，再考虑升级模型。',
    ],
  },
  // 来源：Anthropic 于 2026-06-09 公开发布 Claude Fable 5；下列定位结合官方公开发布
  // 与当日公开报道整理，文档不固化价格、限速与权限，以控制台为准。
  // slug=claude-fable-5 ←→ modelId=claude-fable-5
  'claude-fable-5': {
    provider: 'Anthropic',
    tagline: 'Anthropic 最新公开发布的 Mythos 级 Claude，主打长任务、代码、复杂知识工作与高强度 Agent 协作。',
    capabilities: ['Mythos-class', '长周期 Agent', 'tool use', '视觉理解'],
    scenarios: ['长周期 Agent 编码', '复杂知识工作', '高难度多步推理', '研究与分析任务'],
    overview: [
      'Claude Fable 5 是 Anthropic 在 2026-06-09 公开发布的 Claude 新模型；公开报道普遍将其描述为首个面向广泛可用的 Mythos 级 Claude。',
      '公开信息显示，它在软件工程、知识工作、视觉任务以及更长、更复杂的任务上表现突出，可以看作 Anthropic 当前公开发布序列里的最高能力档之一。',
      '对 gpt88.cc 文档站来说，它适合作为新的 Claude 主推入口：如果你想先试 Anthropic 的最新公开能力，优先从这个模型开始。',
    ],
    whenToUse: [
      '需要模型在多轮、多文件、多步骤任务里持续推进，而不是只回答一个短问题时',
      '需要做高复杂度代码工作，例如大型代码库迁移、复杂重构、测试修复或长链路 Agent 编码时',
      '需要综合长文档、结构化资料、图像信息和多阶段上下文做判断时',
      '希望把 Claude 路线里的最新公开模型作为默认试验对象时',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可使用 https://api.gpt88.cc，并把请求体 model 设置为 claude-fable-5。',
      'Claude / Anthropic 风格工具统一使用 Base URL https://api.gpt88.cc，再按工具要求填写模型 ID。',
      '如果你不确定当前账号是否已开通，先调用 GET /v1/models 或在控制台查看模型权限，再把默认模型切到 claude-fable-5。',
      '已有 Claude Opus 4.8 或 Claude Opus 4.7 的项目，可先灰度验证一批复杂任务，再决定是否把默认模型切换到 Fable 5。',
    ],
    caveats: [
      '公开报道显示，Claude Fable 5 带有更严格的高风险安全护栏；涉及部分网络安全、生物或化学高风险请求时，系统可能回退到更保守的 Claude Opus 4.8 路径。',
      '公开报道还将其描述为高于 Claude Opus 4.8 的定价档，但 gpt88.cc 文档站不固化价格；实际计费、可用线路、上下文和限速以控制台当前配置为准。',
      '如果你的任务主要是轻量问答或高频批量处理，Haiku、Sonnet 或 GPT mini 一类模型往往更划算，不必默认全量切到 Fable 5。',
    ],
  },
  'claude-fable-5-2': {
    provider: 'Anthropic',
    tagline: 'Claude Fable 5.2：面向最难技术工作的 Anthropic 主推模型，强调长周期编码、科学研究与多 Agent 协作。',
    capabilities: ['技术工作', '长周期 Agent', '代码与工具调用', '科学与金融分析', '视觉与 3D'],
    scenarios: ['大型代码库', '科学研究循环', '金融分析', '3D / 硬件设计', '长时间自主任务'],
    overview: [
      'Anthropic 官方页面将 Claude Fable 5.2 定位为处理最难技术工作的模型，覆盖软件工程、科学研究、数据分析、金融分析以及 3D、硬件和动画设计。官方 API 模型 ID 为 claude-fable-5-2。',
      '官方介绍称，Fable 5.2 能处理含糊问题、验证自己的工作，并在循环中协调子 Agent；这些是厂商定位与自测描述，不是 GPT88 路由上的性能保证。',
      'Anthropic 页面列出 FrontierCode 2.0、FrontierSWE v2、AutomationBench、Terminal-Bench-Science、OSWorld 2.1 等基准。分数来自厂商测试，使用条件、护栏和工具配置必须连同数字一起阅读。',
    ],
    whenToUse: [
      '需要在多个仓库、大型 monorepo 或长链路工具任务中持续推进时',
      '需要科学研究、数据分析、金融分析或复杂知识工作时',
      '需要处理图像、PDF、3D 场景、硬件设计或动画原型时',
      '愿意为质量优先任务记录工具调用、返工和人工审查成本时',
    ],
    integrationNotes: [
      '使用 GPT88 OpenAI 兼容 Base URL，并将请求体 model 设置为 claude-fable-5-2；先调用 GET /v1/models 确认当前账号可见。',
      '先发送最小非流式请求，再分别验证 streaming、tools、结构化输出和长上下文；不要一次性把所有参数加入排错范围。',
      '如果使用 Claude / Anthropic 风格客户端，仍需按 GPT88 当前网关支持的协议和精确模型 ID 配置，并以控制台为准。',
    ],
    caveats: [
      'Anthropic 官方基准和速度、能力描述属于厂商自报；不能直接替代独立复测，也不保证在 GPT88 路由上复现。',
      '官方页面说明，网络安全和生物领域的部分请求会触发护栏或回退到能力更低的模型；应把拒答与回退纳入验收。',
      '价格、上下文、限速、可用线路和 GPT88 账号权限以当前控制台和 API 返回为准。',
    ],
  },
  // slug=claude-fable-5-1 ←→ modelId=claude-fable-5-1
  'claude-fable-5-1': {
    provider: 'Anthropic',
    tagline: 'Claude Fable 5.1 主推迭代，适合复杂推理、长周期 Agent 与高价值知识工作。',
    capabilities: ['复杂推理', '长周期 Agent', '代码理解', '工具调用'],
    scenarios: ['复杂代码任务', '企业知识库', '长文档分析', '多步骤自动化'],
    overview: [
      'Claude Fable 5.1 是 GPT88 当前主推目录中的 Claude Fable 迭代版本，适合需要持续理解上下文、拆解任务并推进多个步骤的工作流。',
      '它更适合质量优先的 Agent、代码和知识工作场景，不建议仅凭模型名称推断固定的上下文、价格或工具能力。',
      '如果你的业务已经使用 Claude Fable 5，可以用同一批评测样本对比 5.1 的完成率、返工量、延迟和实际用量，再决定是否切换默认路由。',
    ],
    whenToUse: [
      '需要多轮规划、工具调用和失败恢复的复杂 Agent 工作流',
      '大型代码库分析、重构、测试修复和跨文件代码审查',
      '需要综合长文档、结构化资料和业务规则的知识工作',
      '希望在 Claude Fable 系列内评估新的质量优先候选时',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可使用 https://api.gpt88.cc，并把请求体 model 设置为 claude-fable-5-1。',
      'Claude / Anthropic 风格客户端也使用 GPT88 Base URL，并按照客户端协议发送精确的模型 ID。',
      '首次接入先调用 GET /v1/models，再发送最小 POST /v1/chat/completions 请求确认当前 API Key、线路和模型权限。',
      '建议先验证非流式请求，再逐步加入 streaming、tools、结构化输出和多轮上下文，便于定位参数兼容问题。',
    ],
    caveats: [
      '模型可用性、价格、上下文、限速、线路、权限和工具支持以 GPT88 当前控制台配置为准。',
      '新版本可能存在行为、响应速度或参数支持变化，不建议未经灰度直接替换全部生产流量。',
      '高风险请求可能受到更严格的安全策略或拒答处理；应把拒答率和人工升级路径纳入验收标准。',
      '保留已验证的 Claude Fable 5 或 Claude Opus 备用路由，直到 5.1 在真实任务上稳定运行。',
    ],
  },
  // slug=claude-opus-5-5 ←→ modelId=claude-opus-5-5
  'claude-opus-5-5': {
    provider: 'Anthropic',
    tagline: 'Anthropic 最新 Opus 主推模型，面向长周期 Agent 编码、复杂推理和知识工作。',
    capabilities: ['1M 上下文', '128k 输出', 'adaptive thinking', 'tool use'],
    scenarios: ['长周期 Agent 编码', '大型代码库迁移', '复杂知识工作', '多工具自动化'],
    overview: [
      'Claude Opus 5.5 于 2026-09-22 发布，官方定位为面向长时间运行的 agentic coding 与 knowledge work 的 Opus 模型。',
      '官方 Claude API 模型 ID 为 claude-opus-5-5；模型默认支持 1M token 上下文和 128k 最大输出，适合需要持续规划、工具协作和较少返工的复杂任务。',
      'Claude Opus 5.5 的 adaptive thinking 始终开启，通过 effort 参数控制思考深度；当前默认 effort 为 medium。',
    ],
    whenToUse: [
      '大型代码库迁移、重构、bug sweep、测试修复和跨文件代码审查',
      '需要持续规划、多工具调用和失败恢复的长周期 Agent 工作流',
      '需要综合长文档、结构化资料和业务规则的复杂知识工作',
      '希望在 Opus 系列中选择最新主推模型，并以质量优先而不是最低延迟为目标时',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可使用 https://api.gpt88.cc，并把请求体 model 设置为 claude-opus-5-5。',
      'Claude / Anthropic 风格工具统一使用 Base URL https://api.gpt88.cc，再按工具要求发送精确的模型 ID。',
      '首次接入先调用 GET /v1/models，再发送最小 POST /v1/chat/completions 请求确认当前 API Key、线路和模型权限。',
      '如果从 Claude Opus 5 迁移，检查 thinking、tool_choice、computer use 和 tool-call 间文本返回格式等参数差异，再逐步加入 streaming、tools 和长上下文。',
    ],
    caveats: [
      'GPT88 的可用性、价格、上下文、限速、线路、权限和工具支持以当前控制台及 GET /v1/models 返回为准。',
      '模型于 2026-09-22 新发布，建议先用固定评测集和小流量灰度验证质量、延迟、工具调用和实际用量。',
      'adaptive thinking 始终开启；原生 Claude Messages API 迁移时不要继续发送 thinking disabled/enabled 配置，应改用 effort 控制思考深度。',
      '保留已验证的 Claude Fable 5.1、Claude Opus 4.8 或其他稳定路由作为回退，直到真实业务任务验证完成。',
    ],
  },
  // slug=claude-opus-4-8 ←→ modelId=claude-opus-4-8
  'claude-opus-4-8': {
    provider: 'Anthropic',
    tagline: 'Anthropic 当前最强通用可用 Opus 模型，面向长周期 Agent 编码、复杂推理和专业知识工作。',
    capabilities: ['1M 上下文', '128k 输出', 'adaptive thinking', 'tool use'],
    scenarios: ['长周期 Agent 编码', '大型代码库迁移', '复杂文档分析', '企业知识工作'],
    overview: [
      'Claude Opus 4.8 是 Anthropic 在 2026-05-28 发布的 Opus 系列模型，官方定位为当前最强的 generally available model。',
      '它建立在 Claude Opus 4.7 之上，重点增强长周期 agentic coding、复杂推理、专业知识工作、工具调用可靠性和长上下文任务稳定性。',
      '官方文档显示，Claude Opus 4.8 在 Claude API、Amazon Bedrock 和 Vertex AI 上默认支持 1M token context window；Microsoft Foundry 为 200k context。最大输出为 128k tokens。',
    ],
    whenToUse: [
      '需要模型在大型代码库里做迁移、重构、bug sweep、测试修复或跨文件代码审查时',
      '需要长周期 Agent 工作流持续推进、多工具协作、遇到阻碍后自动恢复时',
      '需要综合长文档、财报、法律材料、研究资料、表格和多阶段项目上下文时',
      '需要专业知识工作输出更少返工、更强自检和更高结构化质量时',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可使用 https://api.gpt88.cc，并把请求体 model 设置为 claude-opus-4-8。',
      'Claude / Anthropic 风格工具统一使用 Base URL https://api.gpt88.cc，再按工具要求填写模型 ID。',
      'Claude Opus 4.8 默认 effort 为 high；如果你的客户端显式设置 effort，则以客户端设置为准。',
      '模型支持 adaptive thinking；简单任务可直接响应，复杂多步骤问题会按需触发推理。',
      '它继承 Claude Opus 4.7 的工具和平台能力，并新增 mid-conversation system messages、公开 refusal stop_details、fast mode research preview、更低的 prompt cache 最小长度等能力。',
    ],
    caveats: [
      '新上模型的价格、限速、上下文、权限和可用线路以 gpt88.cc 控制台当前配置为准。',
      '如果业务已有 claude-opus-4-7 稳定链路，可先灰度切换到 claude-opus-4-8，再扩大使用范围。',
      '与 Claude Opus 4.7 一样，Messages API 下不支持把 temperature、top_p、top_k 设置为非默认值；相关参数请省略，并用提示词控制输出风格。',
      '如果走 Claude 原生 Messages API，adaptive thinking 需要显式设置 thinking: {type: "adaptive"}；未设置时 thinking 不会自动开启。',
      'Claude Opus 4.8 不支持旧式 extended thinking budget；需要思考模式时使用 adaptive thinking 和 effort 参数。',
    ],
  },
  // slug=claude-opus-4-7 ←→ modelId=claude-opus-4-7
  'claude-opus-4-7': {
    provider: 'Anthropic',
    tagline: 'Anthropic Claude 系列旗舰，复杂推理与长文档处理顶配。',
    capabilities: ['长上下文', '高质量推理', 'function calling', '视觉理解'],
    scenarios: ['复杂 Agent 决策', '长文档分析', '研究综述', '代码评审'],
    overview: [
      'Claude Opus 4.7 是当前 Claude 系列中的旗舰定位模型，偏向高质量推理、长文档理解与复杂任务拆解。',
      '如果你的需求不是“最快”，而是“在复杂输入下尽量稳定、尽量少返工”，它通常是最值得先试的一档。',
    ],
    whenToUse: [
      '需要处理长篇材料、长上下文对话或多轮任务规划时',
      '对输出质量、逻辑完整性和解释性要求较高时',
      '需要把模型放进 Agent / tool use 工作流做复杂决策时',
      '需要兼顾文本与图像理解的高质量多模态场景时',
    ],
    integrationNotes: [
      '如果你的工具是 OpenAI 风格（如 OpenAI SDK、Cursor、OpenCode），优先从 https://api.gpt88.cc 起步。',
      '如果你的工具是 Claude / Anthropic 风格（如 Claude Code、Anthropic SDK），统一使用 Base URL https://api.gpt88.cc，并按工具要求发送 Claude 风格请求。',
      '建议先用最小请求验证 API Key、模型名与线路，再扩展到长文档或复杂 Agent 工作流。',
    ],
    caveats: [
      '旗舰模型通常更适合质量优先场景；价格、可用性、上下文与速率限制以控制台为准。',
      '如果你更看重吞吐或延迟，可先用 Haiku / mini / flash 一类模型验证链路。',
    ],
  },
  // slug=claude-opus-4-6 ←→ modelId=claude-opus-4-6
  'claude-opus-4-6': {
    provider: 'Anthropic',
    tagline: 'Claude 4.6 Opus，写作与推理稳定，适合企业级 Agent。',
    capabilities: ['长上下文', '高质量写作', 'function calling', '视觉理解'],
    scenarios: ['长文档分析', '产品文案', '高质量翻译', 'Agent 决策'],
    overview: [
      'Claude Opus 4.6 是 Opus 系列的强推理版本，适合需要质量稳定、输出风格成熟的任务。',
      '与偏轻量的模型相比，它更像“复杂任务的主力机型”，尤其适合长文档和高质量文本生成。',
    ],
    whenToUse: [
      '长文档解读、报告总结、研究综述',
      '高质量写作、改写、翻译与内容整理',
      '企业内部知识助手或复杂流程型 Agent',
      '需要 function calling 的多步骤任务',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可直接把 base_url 指到 https://api.gpt88.cc，再把 model 写成 claude-opus-4-6。',
      'Claude 风格工具同样使用 Base URL https://api.gpt88.cc，减少路径配置差异。',
      '第一次接入建议先用一条最小请求确认模型名和 Key 都有效，再进入正式业务。',
    ],
    caveats: [
      '不同账号是否开放、默认线路表现如何，以 gpt88.cc 控制台当前配置为准。',
      '如果你更在意实时响应速度，可考虑 Sonnet / Haiku 等更轻量的 Claude 变体。',
    ],
  },
  // slug=claude-sonnet-4-6 ←→ modelId=claude-sonnet-4-6
  'claude-sonnet-4-6': {
    provider: 'Anthropic',
    tagline: 'Sonnet 4.6，速度/质量平衡，主流业务集成首选。',
    capabilities: ['快速响应', 'function calling', '视觉理解', '流式响应'],
    scenarios: ['通用对话', '客服 / 工单分析', '内容审核', '生产 SaaS'],
    overview: [
      'Claude Sonnet 4.6 是 Claude 系列里速度与质量平衡感很强的一档，适合作为很多业务的默认主力模型。',
      '它通常比旗舰型 Opus 更轻、更快，但仍保留了较好的推理与工具调用体验。',
    ],
    whenToUse: [
      '通用对话、客服、工单处理等高频请求场景',
      '希望兼顾模型质量与响应速度的 SaaS 产品',
      '需要图像理解或工具调用，但不一定要用最重型模型时',
      '作为团队默认模型起步，再按需求切换到更强或更轻量的型号',
    ],
    integrationNotes: [
      'OpenAI 风格工具可以把它当作通用聊天模型直接使用，最适合快速验证一整条业务链路。',
      'Claude 风格工具（如 Claude Code）也很适合作为默认工作模型，兼顾成本、速度与稳定性。',
      '如果你要做 streaming 或 tool use，建议先用最小请求确认模型在当前 Key 上已开放。',
    ],
    caveats: [
      '“默认主力”不代表适合所有场景；复杂长文档可升级到 Opus，轻量批量任务可降到 Haiku。',
      '价格、限速、是否支持视觉等实时能力以控制台为准。',
    ],
  },
  // slug=claude-haiku-5-5 ←→ modelId=claude-haiku-5-5
  'claude-haiku-5-5': {
    provider: 'Anthropic',
    tagline: 'Claude Haiku 5.5，面向低延迟与高吞吐场景的新一代轻量主推模型。',
    capabilities: ['低延迟定位', '高吞吐定位', '轻量 Agent 步骤', '批量文本处理'],
    scenarios: ['高频对话', '分类与抽取', '客服与工单', '轻量 Agent 子任务'],
    overview: [
      'Anthropic 将 Claude Haiku 5.5 定位为迄今最快、最便宜、能力最强的小模型，并称其平均运行成本约比 Claude Haiku 4.5 低 75%。这是发布方定位，具体表现仍要用你的工作负载验证。',
      '它适合放在高频、边界清晰、重视响应速度和吞吐的链路中；复杂长文档、多步规划或高质量最终输出仍应与更强模型做分层路由。',
      '当前公开 GPT88 模型广场尚未同步 Haiku 5.5，这里先保留主推入口；真实 API model ID、价格、权限和线路以控制台与 GET /v1/models 返回为准。',
    ],
    whenToUse: [
      '高频客服、工单、分类、抽取和审核辅助',
      '批量改写、摘要、路由和结构化文本处理',
      '把轻量模型作为 Agent 的检索、判断或格式化子步骤',
      '在固定评测集上比较速度、质量、错误率和实际用量',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可以先将 model 设置为 claude-haiku-5-5，并用最小请求确认当前 Key 是否开放。',
      'Claude 或 Anthropic 风格工具使用 GPT88 Base URL 和客户端要求的原生请求格式；不要把目录展示名当作权限证明。',
      '先验证非流式、流式、结构化输出和工具调用，再逐步接入批量或长上下文工作流。',
      '保留一个已验证的 Sonnet、Opus 或其他轻量模型作为回退，并记录首 token 延迟、端到端延迟、成功率和实际用量。',
    ],
    caveats: [
      '公开发布信息没有给出 GPT88 路由的固定价格、上下文上限、速率、工具或视觉能力；这些字段以当前控制台配置为准。',
      '“更快、更便宜、更强”的发布方定位不等于每个提示词、并发级别或线路都会得到同样结果，需使用代表性任务验证。',
      '新模型接入建议先灰度运行，确认质量、延迟、错误和用量后再改变生产默认路由。',
    ],
  },
  // slug=claude-haiku-4-5-20251001 ←→ modelId=claude-haiku-4-5-20251001
  'claude-haiku-4-5-20251001': {
    provider: 'Anthropic',
    tagline: 'Claude Haiku 4.5（2025-10-01 版本），低延迟高吞吐，分类与抽取首选。',
    capabilities: ['低延迟', '高吞吐', 'function calling'],
    scenarios: ['批量分类', '客服问答', '信息抽取', '审核辅助'],
    overview: [
      'Claude Haiku 4.5 是偏轻量与高吞吐的一档，适合把“每次请求都很快”放在优先级更高的位置。',
      '如果你已经验证过接入链路，想进一步控制响应时间或承载更高并发，它通常是更稳妥的起点。',
    ],
    whenToUse: [
      '分类、抽取、审核等结构化任务',
      '客服问答、批量生成、轻量助手',
      '作为 Agent 子步骤模型而非最终高质量输出模型',
      '需要低延迟与高吞吐的后台工作流',
    ],
    integrationNotes: [
      'OpenAI 风格与 Claude 风格工具都能接入；优先按你现有工具生态选择路径，不必为了模型切协议。',
      '建议把它作为默认轻量模型，而不是直接拿来替代所有复杂任务。',
      '如果你的业务里同时存在“轻量请求 + 少量高复杂请求”，可以把 Haiku 与 Opus / GPT 主力组合使用。',
    ],
    caveats: [
      '轻量模型并不适合所有高复杂度任务；遇到多步规划、超长输入时建议升级。',
      '实际速度、费用与可用模型范围以控制台为准。',
    ],
  },
  // slug=gpt-5-5 ←→ modelId=gpt-5.5
  'gpt-5-5': {
    provider: 'OpenAI',
    tagline: 'GPT-5.5，OpenAI 最新旗舰，多模态与工具调用稳定。',
    capabilities: ['function calling', '视觉理解', 'JSON Mode', '长上下文'],
    scenarios: ['通用智能体', '产品化 SaaS', '多模态助手'],
    overview: [
      'GPT-5.5 是 OpenAI 系列的旗舰档，适合把通用性、工具调用能力和多模态扩展一起考虑的场景。',
      '如果你的团队原本就熟悉 OpenAI 风格 SDK，把默认示例切到 GPT-5.5 往往上手最顺。',
    ],
    whenToUse: [
      '通用智能体、产品化 SaaS、复杂工作流',
      '需要 JSON 输出、结构化解析或 function calling 的场景',
      '需要兼顾图像理解与文本推理的多模态任务',
      '团队已有 OpenAI 工具链，希望最低摩擦接入时',
    ],
    integrationNotes: [
      'OpenAI 风格工具优先从 https://api.gpt88.cc 起步，这是最接近原生体验的接法。',
      '如果只是要验证连通性，可以先用一条 chat/completions 最小请求，再逐步加上 tools / JSON Mode。',
      '做产品化接入时，建议把模型名、线路与 Key 分开管理，方便按环境切换。',
    ],
    caveats: [
      '是否开放视觉、上下文上限、可用线路与计费策略以控制台实时配置为准。',
      '若你更看重低延迟或预算，可考虑同系列更轻量的 mini / 低阶模型。',
    ],
  },
  // slug=gpt-5-4 ←→ modelId=gpt-5.4
  'gpt-5-4': {
    provider: 'OpenAI',
    tagline: 'GPT-5.4，可用性高、价格友好的主力对话模型。',
    capabilities: ['function calling', 'JSON Mode', '流式响应'],
    scenarios: ['SaaS 集成', '通用对话', '工作流自动化'],
    overview: [
      'GPT-5.4 是兼顾稳定性、可用性与成本感知的主力对话模型，适合作为很多应用的默认 OpenAI 路线起点。',
      '它比旗舰型更容易作为业务默认值落地，同时仍保留较好的工具调用和结构化输出体验。',
    ],
    whenToUse: [
      '通用对话、工单流转、业务自动化',
      '希望快速接入 OpenAI 兼容生态的 SaaS 团队',
      '需要 JSON Mode / 流式输出 / function calling 的中等复杂任务',
      '把 GPT 系列作为默认主力，再按需要切向更强或更轻量的模型',
    ],
    integrationNotes: [
      '如果你的工程已经使用 OpenAI Python / Node SDK，把 base_url 改成 https://api.gpt88.cc 即可起步。',
      '建议在正式接入前先跑一次 streaming 与非 streaming 两条请求，确认工具路径都没配错。',
      '做工作流自动化时，可先固定模型名与线路，再在不同环境里切换 API Key。',
    ],
    caveats: [
      '价格、可用模型范围、线路表现与功能开关以控制台为准。',
      '面对更复杂的长文档或多模态需求时，可能需要升级到更高阶模型。',
    ],
  },
  // slug=gpt-5-4-mini ←→ modelId=gpt-5.4-mini
  'gpt-5-4-mini': {
    provider: 'OpenAI',
    tagline: 'GPT-5.4 mini，低成本高吞吐版本，适合大量短请求。',
    capabilities: ['低延迟', '高吞吐', 'function calling'],
    scenarios: ['日志摘要', '分类标注', '智能体子任务'],
    overview: [
      'GPT-5.4 mini 是 GPT 系列里的轻量版本，更适合大量短请求、批量任务和低延迟工作流。',
      '它适合作为“先跑通业务，再看是否升级模型”的低门槛起点。',
    ],
    whenToUse: [
      '日志摘要、分类标注、批量审核',
      'Agent 子任务、工具调度前的预处理',
      '对响应速度与吞吐更敏感的后台服务',
      '需要较低成本验证业务闭环时',
    ],
    integrationNotes: [
      '在 OpenAI 风格 SDK 中可直接作为 chat/completions 的默认 model。',
      '如果你已经有高质量模型做最终输出，可以把 mini 放在预处理、路由或筛选阶段。',
      '先用最小请求压一遍并发和时延，再决定是否需要提升到更高阶模型。',
    ],
    caveats: [
      '轻量模型更适合高频短请求；复杂推理或长文档任务可能需要升级。',
      '实际计费、限速和可用模型范围以控制台为准。',
    ],
  },
  // slug=gpt-5-3-codex ←→ modelId=gpt-5.3-codex
  'gpt-5-3-codex': {
    provider: 'OpenAI',
    tagline: 'GPT-5.3 Codex，针对代码场景优化的代码生成模型。',
    capabilities: ['代码生成', '代码补全', 'function calling'],
    scenarios: ['代码助手', '代码审查', '测试生成', '脚本编写'],
    overview: [
      'GPT-5.3 Codex 面向代码生成、补全、重构和自动化开发场景，是偏工程生产力的一档模型。',
      '如果你想把 gpt88.cc 接到代码工具、脚本工具或开发工作流里，它是很自然的优先候选。',
    ],
    whenToUse: [
      '生成代码片段、测试、脚本与工具封装',
      '做代码审查、重构建议和自动化开发辅助',
      '把模型嵌入 IDE / CLI / Agent 开发链路中',
      '需要 function calling 配合代码工作流时',
    ],
    integrationNotes: [
      '在 OpenAI 风格 SDK 与开发工具里最容易接入，适合作为代码类默认模型。',
      '建议先用一个最小代码任务验证输出风格，再决定是否固定为团队默认代码模型。',
      '如果你的工具偏 Claude 风格，也统一通过 Base URL https://api.gpt88.cc 接入，但仍要确认工具支持的请求结构。',
    ],
    caveats: [
      '代码模型的行为会受提示词、工具调用方式和上下文拼接影响，实际效果需结合你的代码库验证。',
      '可用性、限速、价格与模型开放范围以控制台为准。',
    ],
  },

  // ── 次主推：Anthropic 系列（含 -thinking 变体） ────────────────────
  // 来源：Anthropic 官网 model cards（claude.com/news 与 docs.anthropic.com 公开页）；
  // -thinking 强调延迟换深度推理，思考链可作为 capability 标签；
  // 网上查找补充于 2026-05-09。
  // slug=claude-opus-4-6-thinking ←→ modelId=claude-opus-4-6-thinking
  'claude-opus-4-6-thinking': {
    provider: 'Anthropic',
    tagline: 'Claude Opus 4.6 思考模式，延迟换深度推理，复杂规划首选。',
    capabilities: ['思考链', '长上下文', 'function calling', '视觉理解'],
    scenarios: ['复杂规划', '科研推理', '深度代码评审', '多步 Agent'],
    overview: [
      'Claude Opus 4.6 Thinking 可理解为 Opus 4.6 的深度推理变体，更强调思考过程和复杂任务拆解。',
      '它适合在“回答要慢一点没关系，但尽量更稳、更完整”这种诉求下使用。',
    ],
    whenToUse: [
      '复杂规划、科研推理、多步问题求解',
      '需要先推理再决定工具调用顺序的 Agent',
      '高复杂度代码分析和架构评审',
    ],
    integrationNotes: [
      'Claude 风格工具通常更适合作为 thinking 变体的第一接入面，尤其是在开发助手工作流中。',
      'OpenAI 风格 SDK 也可以走 https://api.gpt88.cc，只需把 model 指向 claude-opus-4-6-thinking。',
      '先用短提示验证路径，再逐步扩展到多步推理任务。',
    ],
    caveats: [
      'thinking 变体通常意味着更高延迟；速度、价格与是否开放以控制台为准。',
      '如果只做轻量对话或批量任务，不一定比非 thinking 版本更划算。',
    ],
  },
  // 来源：Anthropic Claude 4.5 Sonnet 官方说明，2025-09-29 发布；
  // 网上查找补充于 2026-05-09。
  // slug=claude-sonnet-4-5-20250929 ←→ modelId=claude-sonnet-4-5-20250929
  'claude-sonnet-4-5-20250929': {
    provider: 'Anthropic',
    tagline: 'Claude Sonnet 4.5（2025-09-29 版本），均衡型主力，工具与视觉稳定。',
    capabilities: ['function calling', '视觉理解', '流式响应', '中等延迟'],
    scenarios: ['通用对话', '工单分析', '内容审核', 'Agent 子任务'],
    overview: [
      'Claude Sonnet 4.5 是较成熟的一代 Sonnet 版本，适合追求稳定与兼容性的团队继续沿用。',
      '如果你不打算立即切到最新版本，它仍是可靠的平衡型方案。',
    ],
    whenToUse: [
      '通用对话、客服和内容审核',
      '需要视觉理解或工具调用但不追求旗舰级复杂推理时',
      '已经围绕 Sonnet 4.5 做过内部验证的老项目',
    ],
    integrationNotes: [
      '对已有 Claude 系工作流而言，迁移摩擦通常较小。',
      '如果你的团队使用 OpenAI 兼容 SDK，也可以通过 /v1 路径直接接入。',
      '建议和最新 Sonnet 版本做一轮小样本对比，再决定是否升级。',
    ],
    caveats: [
      '历史版本的行为和开放策略可能会随平台调整变化，以控制台为准。',
      '新接入项目通常优先考虑更新版本，再把 4.5 作为兼容性备选。',
    ],
  },
  // 来源：Anthropic Claude 4.5 Opus 官方说明，2025-11-01 发布；
  // 网上查找补充于 2026-05-09。
  // slug=claude-opus-4-5-20251101 ←→ modelId=claude-opus-4-5-20251101
  'claude-opus-4-5-20251101': {
    provider: 'Anthropic',
    tagline: 'Claude Opus 4.5（2025-11-01 版本），复杂任务上一代旗舰。',
    capabilities: ['长上下文', '高质量写作', 'function calling', '视觉理解'],
    scenarios: ['长文档分析', '复杂决策', '高质量翻译', 'Agent 决策'],
    overview: [
      'Claude Opus 4.5 是上一代高质量旗舰版本，适合重质量、重稳定性的复杂任务。',
      '如果你在迁移旧工作流或对比新旧 Opus 表现，它是很有参考价值的一档。',
    ],
    whenToUse: [
      '复杂决策、长文档分析、高质量文本生成',
      '旧版 Claude 工作流的平滑迁移与对比',
      '对输出一致性要求较高的企业内部任务',
    ],
    integrationNotes: [
      '接入方式与其他 Claude 系模型一致：所有工具统一使用 Base URL https://api.gpt88.cc。',
      '若你已有基于 Opus 4.5 的提示词资产，建议先在小样本上验证迁移成本。',
    ],
    caveats: [
      '作为上一代版本，是否开放、表现是否稳定、价格如何，以控制台为准。',
      '新项目若无历史包袱，通常优先从更新版本开始试。',
    ],
  },
  // 来源：Anthropic 官方对 -thinking 变体的描述：思考链增强、延迟更高；
  // 网上查找补充于 2026-05-09。
  // slug=claude-sonnet-4-5-20250929-thinking ←→ modelId=claude-sonnet-4-5-20250929-thinking
  'claude-sonnet-4-5-20250929-thinking': {
    provider: 'Anthropic',
    tagline: 'Sonnet 4.5 思考模式，平衡型推理增强变体。',
    capabilities: ['思考链', 'function calling', '视觉理解', '中等延迟'],
    scenarios: ['推理任务', '逻辑题求解', '工具规划', '可解释决策'],
    overview: [
      '这是 Sonnet 4.5 的 thinking 变体，适合把“更愿意多想一步”放在优先级前面的任务。',
      '它通常比标准 Sonnet 更偏复杂推理，而不是纯速度导向。',
    ],
    whenToUse: [
      '逻辑题、结构化推理、多步分析',
      '需要先判断再决定调用哪个工具的流程',
      '希望在 Sonnet 速度档位里拿到更强推理能力时',
    ],
    integrationNotes: [
      '建议先在少量复杂样本上验证，确认 thinking 变体带来的收益是否值得。',
      '如果你的工具可以直接切模型名，不必重构接口，只需替换默认 model。',
    ],
    caveats: [
      'thinking 变体通常延迟更高，真实体验和可用性以控制台为准。',
      '对于高并发、短请求场景，普通 Sonnet 可能更合适。',
    ],
  },
  // 来源：同上；网上查找补充于 2026-05-09。
  // slug=claude-sonnet-4-6-thinking ←→ modelId=claude-sonnet-4-6-thinking
  'claude-sonnet-4-6-thinking': {
    provider: 'Anthropic',
    tagline: 'Sonnet 4.6 思考模式，最新平衡型推理增强变体。',
    capabilities: ['思考链', 'function calling', '视觉理解', '流式响应'],
    scenarios: ['推理任务', 'Agent 规划', '代码审查', '复杂客服'],
    overview: [
      'Sonnet 4.6 Thinking 结合了较新的 Sonnet 基座与 thinking 增强，适合平衡型复杂任务。',
      '它通常比标准 Sonnet 更适合多步推理和 Agent 规划，但不追求极致低延迟。',
    ],
    whenToUse: [
      '复杂客服分析、工具规划、代码审查',
      '想要比普通 Sonnet 更强的推理，但又不一定上 Opus 时',
      '需要边流式输出边做结构化思考的场景',
    ],
    integrationNotes: [
      '在 Claude Code、Anthropic SDK、Agent 框架中都适合作为“中高复杂度工作模型”。',
      '接入路径与其他 Claude 模型一致，不需要为 thinking 版本改接口结构。',
    ],
    caveats: [
      '延迟、费用、功能开关和模型开放范围以控制台为准。',
      '如果你的请求主要是轻量对话，Haiku / 标准 Sonnet 可能更合适。',
    ],
  },
  // 来源：同上；网上查找补充于 2026-05-09。
  // slug=claude-opus-4-5-20251101-thinking ←→ modelId=claude-opus-4-5-20251101-thinking
  'claude-opus-4-5-20251101-thinking': {
    provider: 'Anthropic',
    tagline: 'Claude Opus 4.5 思考模式（2025-11-01），上一代旗舰深度推理变体。',
    capabilities: ['思考链', '长上下文', 'function calling', '视觉理解'],
    scenarios: ['深度推理', '复杂规划', '法律 / 金融分析', '多步 Agent'],
    overview: [
      '这是 Opus 4.5 的 thinking 版本，面向更深的推理过程和更复杂的问题拆解。',
      '它适合在“宁愿慢一点，也要尽量推理完整”的要求下使用。',
    ],
    whenToUse: [
      '法律、金融、研究等高复杂度分析',
      '多步 Agent、复杂规划、审慎型决策',
      '需要把长上下文与思考过程结合时',
    ],
    integrationNotes: [
      '优先用少量高价值样本验证，而不是先拿它跑高频批量任务。',
      '如果已有 Opus 4.5 工作流，可以在同样的接口结构下直接切模型做对比。',
    ],
    caveats: [
      'thinking 变体常常意味着更高延迟与不同的使用成本；以控制台为准。',
      '是否比非 thinking 版本更适合你的任务，需要实测而不是预设。',
    ],
  },

  // ── 次主推：Google + OpenAI + 国产开源系列 ─────────────────────────
  // 来源：Google Gemini 官网（gemini.google.com / ai.google.dev）公开介绍：
  // Flash 强调低延迟、Pro 强调高质量、preview 表示预览版；
  // 网上查找补充于 2026-05-09。
  // slug=gemini-3-flash-preview ←→ modelId=gemini-3-flash-preview
  'gemini-3-flash-preview': {
    provider: 'Google',
    tagline: 'Gemini 3 Flash 预览版，Google 低延迟多模态主力。',
    capabilities: ['低延迟', '视觉理解', 'function calling', '流式响应'],
    scenarios: ['实时对话', '多模态助手', '图像问答', '语音交互前端'],
    overview: [
      'Gemini 3 Flash Preview 面向低延迟多模态交互，适合先追求“快”和“多模态能跑通”的场景。',
      '如果你需要做图像问答、实时助手或前端交互，它通常比更重型的 Pro 版本更容易落地。',
    ],
    whenToUse: [
      '实时对话、图像问答、多模态助手',
      '对响应速度敏感的交互式产品',
      '希望快速验证 Google 系列模型接入时',
    ],
    integrationNotes: [
      '如果你用 OpenAI 风格工具，先走 https://api.gpt88.cc 再把 model 切到 gemini-3-flash-preview。',
      '多模态请求建议先从单一图片或最小输入起步，验证字段格式。',
    ],
    caveats: [
      'preview 版本的可用性、稳定性和功能边界以控制台为准。',
      '低延迟不等于适合复杂长文档推理；更复杂场景可对比 Pro 版本。',
    ],
  },
  // slug=gemini-3-8-flash ←→ modelId=gemini-3.8-flash
  'gemini-3-8-flash': {
    provider: 'Google',
    tagline: 'Gemini 3.8 Flash 主推模型，面向低延迟、多模态与高频 Agent 子任务。',
    capabilities: ['低延迟定位', '多模态理解', '结构化输出', '工具调用'],
    scenarios: ['实时助手', '图像问答', '信息抽取', 'Agent 子任务'],
    overview: [
      'Gemini 3.8 Flash 是 GPT88 当前主推目录中的 Google Flash 系列模型，适合追求响应速度、吞吐和多模态输入处理的产品工作流。',
      '它可以作为复杂 Agent 的快速路由层，用于意图识别、信息抽取、工具选择、内容初筛和中间步骤，再把高难度任务升级到更强模型。',
      '模型名中的 Flash 只代表当前目录定位，不等于固定的延迟或费用承诺；实际表现需要在你的提示词、并发和线路条件下验证。',
    ],
    whenToUse: [
      '实时对话、交互式助手和对首 token 延迟敏感的场景',
      '图像问答、多模态信息抽取和视觉内容初筛',
      'Agent 工作流里的意图识别、工具选择、字段抽取和结果整理',
      '高频、短上下文、成本敏感的批量任务与内容预处理',
    ],
    integrationNotes: [
      'OpenAI 兼容工具可使用 https://api.gpt88.cc，并把请求体 model 设置为 gemini-3.8-flash。',
      '首次接入先调用 GET /v1/models，再发送最小 POST /v1/chat/completions 请求确认当前 API Key 的模型权限。',
      '多模态请求先从一条文本或单张图片开始，确认字段格式后再加入多轮上下文、工具调用和流式输出。',
      '建议把 Gemini 3.8 Flash 放在快速路由层，并为长文档复杂推理保留升级到 Pro 或其他高能力模型的策略。',
    ],
    caveats: [
      '模型可用性、价格、上下文、限速、线路、视觉能力和工具支持以 GPT88 当前控制台配置为准。',
      'Flash 定位不代表所有请求都会低延迟；图片大小、上下文长度、工具数量和上游拥塞都会影响响应。',
      '多模态与结构化输出应分别测试，不能只用纯文本成功结果推断全部能力已经可用。',
      '生产上线前记录成功率、首 token 延迟、端到端耗时、重试率和实际用量，并保留质量更高的备用模型。',
    ],
  },
  // 来源：同上；preview 阶段 Pro 版本面向高质量推理；
  // 网上查找补充于 2026-05-09。
  // slug=gemini-3-pro-preview ←→ modelId=gemini-3-pro-preview
  'gemini-3-pro-preview': {
    provider: 'Google',
    tagline: 'Gemini 3 Pro 预览版，Google 高质量多模态推理模型。',
    capabilities: ['长上下文', '视觉理解', 'function calling', '高质量推理'],
    scenarios: ['长文档分析', '多模态推理', '研究综述', '复杂 Agent'],
    overview: [
      'Gemini 3 Pro Preview 更偏高质量推理与多模态综合能力，适合作为 Google 系高阶选项。',
      '如果你既要文本推理，也要图片理解和更完整的输出，它通常比 Flash 更适合深入验证。',
    ],
    whenToUse: [
      '长文档分析、多模态推理、复杂 Agent',
      '需要综合文本与图像信息的产品流程',
      '想评估 Google 系高质量模型上限时',
    ],
    integrationNotes: [
      '建议先用最小 chat/completions 跑通，再逐步增加图片、多轮或工具调用。',
      'OpenAI 风格 SDK 通常是最自然的接入起点；字段命名更接近现有工程习惯。',
    ],
    caveats: [
      'preview 版本的行为与开放策略可能变化；是否开放视觉与上下文边界以控制台为准。',
      '相比 Flash，它更适合质量优先而非纯低延迟任务。',
    ],
  },
  // 来源：Google Gemini 3.1 Pro preview（公开日志公布的小版本迭代）；
  // 网上查找补充于 2026-05-09。
  // slug=gemini-3-1-pro-preview ←→ modelId=gemini-3.1-pro-preview
  'gemini-3-1-pro-preview': {
    provider: 'Google',
    tagline: 'Gemini 3.1 Pro 预览版，3 系列稳定性增强迭代。',
    capabilities: ['长上下文', '视觉理解', 'function calling', '高质量推理'],
    scenarios: ['长文档分析', '多模态推理', '科研综述', 'Agent 决策'],
    overview: [
      'Gemini 3.1 Pro Preview 可以理解为 3 系列 Pro 方向的迭代版本，侧重稳定性与质量延续。',
      '如果你在比较同系列预览版差异，它适合作为 Google 多模态高阶路线的一个候选。',
    ],
    whenToUse: [
      '多模态推理、长文档分析、研究综述',
      '希望在 Google 系列里比较不同 Pro 迭代版本',
      '对图像理解与推理质量有较高要求时',
    ],
    integrationNotes: [
      '接入方式与其他 OpenAI 兼容模型一致，不需要为了小版本迭代重做接口。',
      '建议在你已有提示词集上做 A/B 对比，而不是凭名称直接切生产默认值。',
    ],
    caveats: [
      'preview / 小版本迭代的可用性和能力边界以控制台为准。',
      '如果你的首要目标是速度，Flash 版本通常更合适。',
    ],
  },
  // 来源：OpenAI GPT-5 系列公开博客说明：5.2 与 5.5 同代但容量较小、
  // cost-effective 偏向；网上查找补充于 2026-05-09。
  // slug=gpt-5-2 ←→ modelId=gpt-5.2
  'gpt-5-2': {
    provider: 'OpenAI',
    tagline: 'GPT-5.2，与 5 系列同代的成本友好版本。',
    capabilities: ['function calling', 'JSON Mode', '流式响应'],
    scenarios: ['通用对话', '客服问答', '内容生成', '中量级 SaaS'],
    overview: [
      'GPT-5.2 是 GPT-5 系列中的更轻量成员，适合把通用性保留下来，同时兼顾更平衡的资源消耗。',
      '如果你不一定需要旗舰档，但又希望继续走 GPT 系列生态，它是自然的中间位选择。',
    ],
    whenToUse: [
      '通用对话、客服问答、内容生成',
      '中量级 SaaS、工作流自动化、批量任务',
      '想用 GPT 路线但不想一开始就上最高阶模型时',
    ],
    integrationNotes: [
      '最适合直接放入现有 OpenAI SDK 工作流，通过 https://api.gpt88.cc 接入。',
      '建议和 gpt-5.4 / gpt-5.5 做小范围对比，确认质量与成本平衡点。',
    ],
    caveats: [
      '不同账号是否开放、限速如何、价格如何，以控制台为准。',
      '如果任务偏复杂推理或多模态上限，可继续往更高阶 GPT 模型试。',
    ],
  },
  // 来源：DeepSeek 开源 GitHub README 与官网（v4 系列：flash 偏快速、pro 偏完整能力）；
  // 网上查找补充于 2026-05-09。
  // slug=deepseek-v4-flash ←→ modelId=deepseek-v4-flash
  'deepseek-v4-flash': {
    provider: 'DeepSeek',
    tagline: 'DeepSeek V4 Flash，开源系性价比对话模型，低延迟版本。',
    capabilities: ['低延迟', '中英双语', 'function calling', '流式响应'],
    scenarios: ['客服问答', '内容生成', '智能体子任务', '本地化助手'],
    overview: [
      'DeepSeek V4 Flash 是 V4 系列里更偏快速与性价比的一档，适合作为轻量对话或批量任务入口。',
      '如果你更看重低延迟、中文体验或开源系路线，它通常是一个友好的试水点。',
    ],
    whenToUse: [
      '客服问答、内容生成、批量处理',
      '中文或双语任务、轻量 Agent 子任务',
      '需要先验证开源系模型在你业务里的适配性时',
    ],
    integrationNotes: [
      'OpenAI 风格 SDK 可以最快接入；先用最小 chat/completions 请求跑通。',
      '如果你在中国大陆网络里工作，也可以先对比不同线路的时延差异。',
    ],
    caveats: [
      '实际可用性、价格、限速与上下文边界以控制台为准。',
      '对于复杂长文档或代码质量要求更高的场景，可对比 Pro 版本。',
    ],
  },
  // 来源：同上；pro 版本支持长上下文与函数调用；
  // 网上查找补充于 2026-05-09。
  // slug=deepseek-v4-pro ←→ modelId=deepseek-v4-pro
  'deepseek-v4-pro': {
    provider: 'DeepSeek',
    tagline: 'DeepSeek V4 Pro，开源系完整能力对话模型，长上下文 + function calling。',
    capabilities: ['长上下文', 'function calling', '中英双语', '代码生成'],
    scenarios: ['代码助手', '通用 Agent', '长文档处理', '本地化方案'],
    overview: [
      'DeepSeek V4 Pro 是 DeepSeek V4 系列里更完整的一档，适合作为开源系主力对话模型使用。',
      '如果你既关心中文表现，又希望具备较好的代码与工具调用能力，它通常值得进入对比名单。',
    ],
    whenToUse: [
      '长文档处理、通用 Agent、代码助手',
      '中文优先或中英双语任务',
      '想在开源系路线里兼顾能力完整性与接入成本时',
    ],
    integrationNotes: [
      '在 OpenAI 风格工具中最容易落地，最适合用现有 SDK 先快速验证。',
      '如果你正在从其他中文模型迁移，可优先用同一批业务样本对比指令跟随与工具调用表现。',
    ],
    caveats: [
      '是否开放、上下文边界、线路表现与价格以控制台为准。',
      '作为长尾可选模型保留，不代表当前站内默认主推口径。',
    ],
  },
  // slug=qwen3-8-max-preview ←→ modelId=qwen3.8-max-preview
  'qwen3-8-max-preview': {
    provider: 'Alibaba / Qwen',
    tagline: '通义千问 Qianwen3.8Max，面向中文理解、复杂推理、代码和企业 Agent 工作流的主推模型。',
    capabilities: ['中文理解', '复杂推理', '代码生成', 'Function Calling'],
    scenarios: ['中文企业助手', '代码开发', '知识库问答', '多步骤 Agent'],
    overview: [
      'Qianwen3.8Max 是 GPT88 文档站新增的通义千问主推模型，标准 Model ID 为 qwen3.8-max-preview；如果 GPT88 控制台提供平台别名，应以 GET /v1/models 返回为准。',
      '它适合中文优先的复杂任务，也可以用于代码生成、知识整理、结构化输出和多步骤 Agent 工作流。',
    ],
    whenToUse: [
      '中文客服、企业助手、知识库问答和内容生成',
      '需要代码理解、代码生成或结构化输出的开发任务',
      '需要结合工具调用、函数调用和多轮规划的 Agent 工作流',
      '希望在 Qwen 路线中评测高能力模型时',
    ],
    integrationNotes: [
      'OpenAI 兼容工具使用 https://api.gpt88.cc，并把请求体 model 设置为 qwen3.8-max-preview。',
      '首次接入建议先调用 GET /v1/models，再发送最小 POST /v1/chat/completions 请求确认当前 API Key 权限。',
      '可使用现有 OpenAI SDK、cURL、ChatBox、Cursor、Claude Code 或 Codex 等兼容工具接入，具体协议按客户端要求配置。',
    ],
    caveats: [
      '可用线路、价格、上下文长度、限速、工具能力和账号权限以 GPT88 控制台当前配置为准。',
      '优先使用标准模型 ID qwen3.8-max-preview；如果 /v1/models 未返回该模型，应先检查账号权限、线路或 GPT88 是否提供平台别名。',
      '正式上线前请使用中文业务样本、代码样本和工具调用样本进行小流量评测。',
    ],
  },
  // 来源：Moonshot 官方 Kimi K3 API 快速开始与官网，2026-07-17 核验。
  // slug=kimi-k3 ←→ modelId=kimi-k3
  'kimi-k3': {
    provider: 'Moonshot',
    tagline: 'Kimi K3，面向长周期编程、知识工作和复杂 Agent 任务的 Moonshot 旗舰模型。',
    capabilities: ['1M 上下文', '长周期编程', '知识工作', '原生视觉理解', 'Tool Calling'],
    scenarios: ['大型代码库分析', '长文档与知识整理', '复杂推理', '多步骤 Agent'],
    overview: [
      'Kimi K3 是 Moonshot 官方 Kimi API Platform 已发布的旗舰模型，Model ID 为 kimi-k3。',
      '官方资料显示它采用 2.8T 参数规模，支持原生视觉理解和 1M-token 上下文，重点面向长周期编程、知识工作和推理。',
    ],
    whenToUse: [
      '需要理解大型代码库、持续执行多步骤工程任务时',
      '需要处理长文档、知识整理、研究和复杂结构化输出时',
      '需要结合视觉输入、工具调用或 Agent 流程评测时',
    ],
    integrationNotes: [
      'GPT88 统一 API 使用 Base URL https://api.gpt88.cc，Model ID 填 kimi-k3，请求路径为 /v1/chat/completions。',
      'Kimi K3 可按 OpenAI 兼容 SDK、cURL 或 Agent 工具接入；首次使用前建议先调用 GET /v1/models 确认账号权限。',
      'Moonshot 官方直连文档使用 https://api.moonshot.ai/v1；在 GPT88 中应使用 GPT88 官方首页展示的统一 Base URL。',
    ],
    caveats: [
      'Model ID、可用线路、价格、限速和权限以 GPT88 控制台当前配置为准。',
      '1M 上下文不代表每个请求都应发送完整上下文；建议按任务拆分、复用缓存并观察实际延迟和成本。',
      '正式采用前请使用真实代码库、长文档和工具调用样本做小流量评测。',
    ],
  },
  // Moonshot Kimi K3.1 Pro technical blog and API platform, verified 2026-10-24.
  // slug=kimi-k3-1-pro <-> modelId=kimi-k3.1-pro
  'kimi-k3-1-pro': {
    provider: 'Moonshot',
    tagline: 'Kimi K3.1 Pro，面向长程编程、3D 创作、金融研究与 Agent 工作流的旗舰模型。',
    capabilities: ['1M 上下文', '长程编程', '3D 建模', '金融研究', '视觉理解'],
    scenarios: ['复杂代码与终端任务', '3D/CAD 建模', '金融文档分析', '长程 Agent 工作流'],
    overview: [
      'Kimi K3.1 Pro 是 Moonshot 于 2026-10-23 发布的 K3.1 系列首个模型。官方称其为 3T 级模型，支持 1M-token 上下文，并在代码、3D 创作、金融研究和长程 Agent 任务上重点提升。',
      'Moonshot 官方 API 使用 model ID kimi-k3.1-pro；Highspeed 变体为 kimi-k3.1-pro-highspeed。GPT88 是否已开放这些 ID、具体价格和线路以控制台与当前 API Key 的 GET /v1/models 为准。',
      '官方与 Artificial Analysis 的公开评测都显示其 Agent 能力提升明显，但测试 Harness、任务集和评测条件不同，分数不应直接视作同一张统一榜单。',
    ],
    whenToUse: [
      '需要在终端 Harness 中完成多步代码和工程任务时',
      '需要从图像或描述生成 3D/CAD 模型并迭代时',
      '需要检索、交叉核对并分析长篇金融资料时',
      '评测长上下文和工具调用 Agent，并能为结果设置验证环节时',
    ],
    integrationNotes: [
      'GPT88 统一 API 使用 https://api.gpt88.cc；先检查 GET /v1/models 是否返回 kimi-k3.1-pro，再使用账户支持的兼容端点发送最小请求。',
      'Moonshot 官方 API model ID 为 kimi-k3.1-pro；Highspeed 为 kimi-k3.1-pro-highspeed。不同产品或第三方网关可能采用不同模型 ID。',
      'Moonshot Kimi Code 文档说明 K3.1 Pro 仅支持 thinking 模式。第三方兼容层是否支持相同推理参数，应通过当前文档和小请求核对。',
    ],
    caveats: [
      'Moonshot 的发布基准大多由厂商报告；其比较表使用不同模型发布帖、Harness 或 leaderboard 数值，读者应查看脚注和具体任务定义。',
      'Artificial Analysis 独立 Intelligence Index 给出 55 分、位列当时第 4；这是该机构自身综合指标，不代表所有任务或生产场景排名。',
      '1M 是上下文窗口上限，不保证单次请求的延迟、可用额度或实际费用；按真实任务测量输入输出 Token、缓存、重试和成功率。',
      'GPT88 可用线路、价格、上下文、权限和功能以当前控制台及 API Key 为准；公开的 Moonshot 定价不等于 GPT88 的实际计费。',
    ],
  },
  // Source: Z.ai official GLM-5.3-Flash release post, 2026-08-26.
  // slug=glm-5-3-flash <-> modelId=glm-5.3-flash
  'glm-5-3-flash': {
    provider: '智谱 (Zhipu)',
    tagline: 'GLM-5.3-Flash，兼顾多模态理解、Agent 编程与推理效率的 GLM 最新发布款。',
    capabilities: ['原生多模态', '长上下文', '代码与 Agent', '高推理效率'],
    scenarios: ['截图与图像理解', '代码 Agent', '长程工具工作流', '高频复杂任务'],
    overview: [
      '截至 2026-10-24，Z.ai 官方较新公开发布为 GLM-5.3-Flash（2026-08-26），这是 GLM-5 系列首个原生多模态模型。GLM-5.3 是较早发布的旗舰版；Flash 是参数激活更少、侧重推理效率的版本。',
      'Z.ai 报告该模型总参数 320B、激活参数 18B，并支持最高 1M 上下文。官方发布的基准和成本比较属于厂商结果，不构成第三方统一复测或 GPT88 路由表现保证。',
      '官方 API / 权重的开放情况与 GPT88 是否同步是两件事。请先以 GPT88 控制台和当前 API Key 的 GET /v1/models 确认可用模型 ID。',
    ],
    whenToUse: [
      '需要把图像或截图与文本指令一起交给模型处理时',
      '需要进行代码生成、代码库任务或工具驱动的多步 Agent 工作时',
      '希望评估高吞吐、长上下文与能力之间的取舍时',
      '在可验证的代码、视觉问答或办公任务上对比不同 GLM 路线时',
    ],
    integrationNotes: [
      '常见官方 model ID 写作 glm-5.3-flash；GPT88 是否沿用该名称需先通过 GET /v1/models 和控制台确认。',
      'OpenAI 兼容客户端先用 GPT88 Base URL 发送最小文本请求，再分别验证视觉输入、thinking 参数、工具调用与流式响应。',
      '建议固定样本、工具权限与验收标准，对照 glm-5.3 或当前生产模型记录成功率、延迟、Token 用量和返工。',
    ],
    caveats: [
      '“最新发布款”指当前核实到较新的 GLM-5.3-Flash 发布，并不表示它替代 GLM-5.3 成为最强旗舰。',
      'Z.ai Code Bench、Artificial Analysis Index 和成本数字采用各自的测试条件；发布帖的成绩应视为来源方报告。',
      '1M 是上下文上限，不表示所有 GPT88 路线都开放 1M 或拥有相同费用、速度和缓存策略。',
      'GPT88 当前路由、价格、限速、模型 ID、视觉与工具能力以控制台及实际 API Key 权限为准。',
    ],
  },
  // 来源：智谱 GLM 官方网站与开源仓库；5 系列（含 5.1）面向通用对话；
  // 网上查找补充于 2026-05-09。
  // slug=glm-5-1 ←→ modelId=glm-5.1
  'glm-5-1': {
    provider: '智谱 (Zhipu)',
    tagline: '智谱 GLM 5.1，国产通用对话模型，中文场景表现稳定。',
    capabilities: ['中文优势', 'function calling', '流式响应'],
    scenarios: ['中文客服', '本地化助手', '内容生成', '问答系统'],
    overview: [
      'GLM 5.1 是智谱系的通用对话模型，偏向中文体验与通用业务接入。',
      '如果你的业务主要面向中文用户，或者想在国产模型路线里做通用接入，它是值得试的一档。',
    ],
    whenToUse: [
      '中文客服、本地化助手、内容生成',
      '希望用国产路线先验证通用对话链路时',
      '需要 function calling 但不想一开始就切到更复杂的模型组合时',
    ],
    integrationNotes: [
      '建议先通过 OpenAI 风格路径验证连通性，再按业务需求决定是否进入正式工作流。',
      '如果团队里已有 GLM 相关提示词或内部评测数据，迁移摩擦通常较小。',
    ],
    caveats: [
      '中文体验、可用模型范围、上下文边界与费用策略以控制台为准。',
      '若业务更偏多模态或长文档复杂推理，可同步对比其他供应商模型。',
    ],
  },
}

/* ──────────────────────────────────────────────────────────────────
 * 工具：slug 转换 + provider 推断 + 接口路径推断
 *
 * 这些函数都是"展示推断"，不是权威：
 * - canonical_name → slug：仅替换 .，避免被 react-router 当成嵌套路径
 *   （注意 canonical_name 中没有 / 或空格，验证过）
 * - provider 推断：根据常见前缀简单 map；推断不出时返回 display_name 兜底，
 *   避免 UI 上空白；后续如果 marketplace 加了 owned_by 字段，可以替换为权威来源
 * - category → endpoint：按 OpenAI 兼容协议惯例做映射；completion 走 chat
 * ────────────────────────────────────────────────────────────────── */

/** canonical_name → URL safe slug；唯一变换是把 . 换成 - */
export function canonicalToSlug(canonical: string): string {
  return canonical.replaceAll('.', '-')
}

/**
 * 从 modelId 前缀推断 provider；推断不出时回退到 fallbackName（一般是 display_name）。
 *
 * 这是"展示推断"——marketplace 没有权威 provider 字段，
 * 大多数模型 ID 仍能透露厂商系列（claude- / gpt- / gemini- / glm- 等）。
 */
export function inferProvider(modelId: string, fallbackName?: string): string {
  const id = modelId.toLowerCase()
  if (id.startsWith('gpt-') || id.startsWith('gpt5-') || id.startsWith('gpt-5-') || id.startsWith('o1-') || id.startsWith('o3-') || id.startsWith('o4-')) return 'OpenAI'
  if (id.startsWith('claude-')) return 'Anthropic'
  if (id.startsWith('gemini-')) return 'Google'
  if (id.startsWith('deepseek-')) return 'DeepSeek'
  if (id.startsWith('glm-')) return '智谱 (Zhipu)'
  if (id.startsWith('kimi-')) return 'Moonshot'
  if (id.startsWith('qianwen') || id.startsWith('qwen') || id.startsWith('qwen3-') || id.startsWith('qwen-')) return 'Alibaba'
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
  return fallbackName ?? '未知'
}

/**
 * 按 category 映射默认接口路径；completion 视为 chat（PM 决策合并）。
 */
function endpointFromCategory(category: string): ModelEndpoint {
  switch (category) {
    case 'image':
      return { method: 'POST', path: '/v1/images/generations' }
    case 'video':
      return { method: 'POST', path: '/v1/videos/generations' }
    case 'audio':
      return { method: 'POST', path: '/v1/audio/transcriptions' }
    case 'embedding':
      return { method: 'POST', path: '/v1/embeddings' }
    case 'chat':
    case 'completion':
    default:
      return { method: 'POST', path: '/v1/chat/completions' }
  }
}

function endpointForModel(category: string, modelId: string): ModelEndpoint {
  if (usesGeminiGenerateContentImage(modelId)) {
    return { method: 'POST', path: `/v1beta/models/${modelId}:generateContent` }
  }
  return endpointFromCategory(category)
}

/*
 * marketplace 快照里的 canonical_name 偏向机器归一化；少数模型真实可调用的
 * body.model 需要保留官方大小写。例如 NanoBanana2 如果写成 nanobanana2，
 * 用户复制示例后会因为模型 ID 大小写不一致而失败。
 */
const API_MODEL_ID_OVERRIDES: Record<string, string> = {
  nanobanana2: 'NanoBanana2',
}

function apiModelIdFromRow(row: CatalogRow): string {
  return API_MODEL_ID_OVERRIDES[row.canonical_name] ?? row.canonical_name
}

const IMAGE_SIZE_RATIOS = [
  '16:9',
  '1:1',
  '21:9',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  'auto',
]

function usesRatioImageSize(modelId: string): boolean {
  const id = modelId.toLowerCase()
  return id === 'nanobanana2' || id === 'gemini-3-pro-image-preview'
}

function usesGeminiGenerateContentImage(modelId: string): boolean {
  const id = modelId.toLowerCase()
  return id === 'nanobanana2' || id === 'gemini-3-pro-image-preview'
}

/* ──────────────────────────────────────────────────────────────────
 * 长尾模型详情模板生成器
 *
 * 参考来源：apimart 详情页的"信息架构心智"（模型概览 / 适用场景 / 调用说明 / 使用建议），
 * 但不是字段源头。这里不试图为 239 个模型逐个写成白皮书，而是基于
 * provider + category + slug 关键词生成一套保守、可用、面向接入者的说明层。
 *
 * 约束：
 * - 不写死价格 / SLA / 限速 / 上下文长度数字
 * - 不承诺控制台未确认的能力边界
 * - 写法尽量保守：用「通常 / 更适合 / 建议 / 以控制台为准」而不是硬承诺
 * ────────────────────────────────────────────────────────────────── */

function pickVariantHints(model: Pick<ModelEntry, 'slug' | 'modelId' | 'category'>) {
  const id = `${model.slug} ${model.modelId}`.toLowerCase()
  return {
    thinking: id.includes('thinking'),
    flash: id.includes('flash'),
    mini: id.includes('mini'),
    pro: id.includes('pro') || id.includes('opus'),
    coder: id.includes('codex') || id.includes('coder'),
    vision: id.includes('vision'),
  }
}

function categoryOverview(category: ModelCategory): string {
  switch (category) {
    case 'image':
      return '这是一个图像生成模型，适合把文本提示词转成静态图片或视觉素材。'
    case 'video':
      return '这是一个视频生成模型，适合把文本或素材生成短视频片段。'
    case 'audio':
      return '这是一个音频处理模型，适合语音识别、转写或相关媒体处理任务。'
    case 'chat':
    default:
      return '这是一个对话 / 推理类模型，适合通过统一的 chat/completions 接口接入。'
  }
}

function providerOverview(provider: string): string {
  if (provider.includes('Anthropic')) {
    return '它属于 Claude / Anthropic 路线，通常更适合需要长文档理解、复杂推理或 Agent 协作的场景。'
  }
  if (provider.includes('OpenAI')) {
    return '它属于 OpenAI 路线，通常更适合直接接入现有 OpenAI SDK、工具调用和结构化输出工作流。'
  }
  if (provider.includes('Google')) {
    return '它属于 Google Gemini 路线，通常更适合多模态理解、图像输入或综合推理任务。'
  }
  if (provider.includes('DeepSeek')) {
    return '它属于 DeepSeek 路线，通常兼顾中英双语、代码与通用对话场景，适合做开源系方案比较。'
  }
  if (provider.includes('智谱')) {
    return '它属于智谱 GLM 路线，通常更适合中文业务、本地化助手与通用问答系统。'
  }
  if (provider.includes('Moonshot')) {
    return '它属于 Moonshot / Kimi 路线，通常更适合长文本理解、知识整理与信息归纳。'
  }
  if (provider.includes('Alibaba')) {
    return '它属于阿里 Qwen 路线，通常更适合中文与多语言任务，尤其在通用对话与代码方向表现稳定。'
  }
  if (provider.includes('MiniMax')) {
    return '它属于 MiniMax 路线，通常更适合语音、多模态与交互式内容场景。'
  }
  if (provider.includes('Black Forest Labs') || provider.includes('Stability') || provider.includes('Runway') || provider.includes('Kling')) {
    return '它属于媒体生成路线，接入时更需要先确认输出介质、文件格式和任务接口是否与你的工具匹配。'
  }
  return '它是一个可通过 gpt88.cc 统一接口接入的模型，具体能力边界建议结合控制台实时配置确认。'
}

function buildLongTailDetail(
  model: Pick<ModelEntry, 'slug' | 'modelId' | 'name' | 'provider' | 'category' | 'endpoint'>,
): Pick<ModelEntry, 'overview' | 'whenToUse' | 'integrationNotes' | 'caveats'> {
  const hints = pickVariantHints(model)
  const overview = [categoryOverview(model.category), providerOverview(model.provider)]

  if (hints.thinking) {
    overview.push('名称中的 thinking 变体通常意味着它更偏深度推理与多步规划，而不是极致低延迟。')
  } else if (hints.flash || hints.mini) {
    overview.push('名称中的 flash / mini 变体通常更偏低延迟、高吞吐或轻量任务。')
  } else if (hints.pro) {
    overview.push('名称中的 pro / opus 通常表示它更偏质量优先、复杂任务或更完整能力。')
  } else if (hints.coder) {
    overview.push('名称中的 codex / coder 通常表示它更偏代码生成、重构与自动化开发场景。')
  }

  let whenToUse: string[]
  switch (model.category) {
    case 'image':
      whenToUse = [
        '需要把文案或提示词转换成图片素材时',
        '做海报、电商主图、品牌概念图或社媒配图时',
        '先用一条最小 prompt 验证输出风格，再扩展到批量生成时',
      ]
      break
    case 'video':
      whenToUse = [
        '需要根据文本生成短视频片段时',
        '做广告概念、镜头预演或产品演示素材时',
        '先验证异步作业链路，再扩展到更复杂的视频工作流时',
      ]
      break
    case 'audio':
      whenToUse = [
        '做语音转写、字幕、会议纪要或音频理解时',
        '先验证文件上传与返回结构，再接入正式媒体工作流时',
        '需要把音频能力和现有 OpenAI 风格工具统一起来时',
      ]
      break
    case 'chat':
    default:
      whenToUse = [
        '通用对话、知识问答、内容生成或智能助手场景',
        '需要先用统一接口快速验证模型风格与可用性时',
        '希望把模型接入现有 SDK、CLI、IDE 或 Agent 工作流时',
      ]
      if (hints.coder) {
        whenToUse.unshift('代码生成、脚本编写、测试生成与开发自动化场景')
      }
      if (hints.thinking) {
        whenToUse.unshift('复杂推理、多步规划、需要先想清楚再输出的任务')
      }
      if (hints.flash || hints.mini) {
        whenToUse.unshift('轻量对话、批量任务、对延迟与吞吐更敏感的场景')
      }
      if (hints.pro) {
        whenToUse.unshift('长文档分析、复杂决策、质量优先的输出场景')
      }
      break
  }

  const integrationNotes = model.category === 'image' || model.category === 'video'
    ? [
        usesGeminiGenerateContentImage(model.modelId)
          ? 'Google/Gemini 图片模型统一使用图片与多媒体 Base URL https://img.gpt88.cc。'
          : '图片与视频模型统一使用图片与多媒体 Base URL https://img.gpt88.cc。',
        `第一次接入时，建议先用 ${model.endpoint.path} 验证 API Key、模型名 ${model.modelId} 和当前线路是否匹配。`,
        ...(usesGeminiGenerateContentImage(model.modelId)
          ? ['请求体使用 Gemini 原生 contents / generationConfig 结构，返回图片通常在 inlineData.data 中。']
          : []),
      ]
    : [
        `标准 API 使用 Base URL https://api.gpt88.cc，再按工具类型使用对应 endpoint。`,
        `第一次接入时，建议先用一条最小请求验证 API Key、模型名 ${model.modelId} 和当前线路是否匹配。`,
      ]
  if (model.category === 'chat') {
    integrationNotes.push(`如果你的工具支持 chat/completions，请优先从 ${model.endpoint.path} 这条最稳定的主路径开始验证。`)
  }
  if (hints.coder) {
    integrationNotes.push('代码类模型更适合接入 IDE、CLI、测试生成或开发 Agent 场景，建议先用最小代码任务做评估。')
  }
  if (model.category === 'image' || model.category === 'video' || model.category === 'audio') {
    integrationNotes.push('媒体类模型通常先验证上传 / 返回结构，再扩展到正式的素材或媒体管线。')
  }

  const caveats = [
    '价格、限速、SLA、上下文长度、是否开放多模态等动态值以 gpt88.cc 控制台为准。',
    '如果请求延迟偏高或连接不稳定，请先检查 API Key、模型、endpoint 和请求格式。',
  ]
  if (model.category === 'image' && usesGeminiGenerateContentImage(model.modelId)) {
    caveats.unshift(
      `该 Google 图片模型使用 generationConfig.imageConfig.aspectRatio 控制画幅比例，支持 ${IMAGE_SIZE_RATIOS.join(' / ')}；不要传 "1024x1024" 这类像素尺寸，清晰度请使用 imageConfig.imageSize，例如 "1K"。`,
    )
  } else if (model.category === 'image' && usesRatioImageSize(model.modelId)) {
    caveats.unshift(
      `该图像模型使用 size 控制画幅比例，支持 ${IMAGE_SIZE_RATIOS.join(' / ')}；不要传 "1024x1024" 这类像素尺寸，推荐同时传 resolution，例如 "1K"。`,
    )
  }
  if (hints.thinking) {
    caveats.unshift('thinking 变体通常更偏深度推理，实际延迟可能高于普通版本；是否值得切换请结合真实任务验证。')
  } else if (hints.flash || hints.mini) {
    caveats.unshift('flash / mini 变体更适合轻量任务；面对复杂长文档或高质量推理时，可能需要升级到更高阶模型。')
  } else if (hints.pro) {
    caveats.unshift('pro / opus 更偏质量优先；如果你更看重吞吐和低延迟，可先比较轻量模型。')
  }

  return {
    overview,
    whenToUse,
    integrationNotes,
    caveats,
  }
}

/* ──────────────────────────────────────────────────────────────────
 * 请求示例：按分类生成 cURL / Python / Node.js 三段
 *
 * base_url 默认 https://api.gpt88.cc（task t-20260509-7vh34r 已替换全站；
 * 此处直接写当前默认端点的新值，不要再生成旧的历史 API 域名字面量。
 * 旧域名连注释都不应保留，以避免 QA grep 误报，并避免维护者把历史迁移痕迹
 * 误解成仍应继续兼容的运行时地址）。
 * ────────────────────────────────────────────────────────────────── */

function buildExamples(modelId: string, endpoint: ModelEndpoint): ModelExample[] {
  if (usesGeminiGenerateContentImage(modelId)) {
    return [
      {
        label: 'Gemini cURL',
        lang: 'bash',
        code: `export API_KEY="YOUR_GPT88_API_KEY"
export BASE_URL="https://img.gpt88.cc"
export MODEL="${modelId}"

curl -s -X POST \\
  "$BASE_URL/v1/models/$MODEL:generateContent" \\
  -H "x-goog-api-key: $API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "contents": [{
      "parts": [{
        "text": "Create a cinematic 16:9 cyberpunk city at night with neon lights and rain."
      }]
    }],
    "generationConfig": {
      "responseModalities": ["IMAGE"],
      "responseFormat": {
        "image": {
          "aspectRatio": "16:9",
          "imageSize": "2K"
        }
      }
    }
  }' > response.json

jq -r '.. | objects | .inlineData?.data? | select(.)' response.json | head -n 1 | base64 -d > output.png`,
      },
      {
        label: 'macOS base64',
        lang: 'bash',
        code: `jq -r '.. | objects | (.inlineData?.data // .inline_data?.data)? | select(.)' response.json \\
  | head -n 1 \\
  | base64 -D > output.png`,
      },
      {
        label: 'Node.js',
        lang: 'typescript',
        code: `import fs from "node:fs";

const API_KEY = process.env.API_KEY;
const BASE_URL = "https://img.gpt88.cc";
const MODEL = "${modelId}";

const res = await fetch(
  \`\${BASE_URL}/v1/models/\${MODEL}:generateContent\`,
  {
    method: "POST",
    headers: {
      "x-goog-api-key": API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contents: [{
        parts: [{
          text: "Create a cute 1:1 3D icon on a white background with colorful materials and no text.",
        }],
      }],
      generationConfig: {
        responseModalities: ["IMAGE"],
        responseFormat: {
          image: {
            aspectRatio: "1:1",
            imageSize: "1K",
          },
        },
      },
    }),
  },
);

const json = await res.json();
if (!res.ok) throw new Error(JSON.stringify(json, null, 2));

const part = json.candidates?.[0]?.content?.parts?.find(
  p => p.inlineData?.data || p.inline_data?.data,
);

const b64 = part?.inlineData?.data ?? part?.inline_data?.data;
fs.writeFileSync("output.png", Buffer.from(b64, "base64"));
console.log("saved output.png");`,
      },
      {
        label: 'x-goog-api-key',
        lang: 'bash',
        code: `curl -s -X POST \\
  "$BASE_URL/v1/models/$MODEL:generateContent" \\
  -H "x-goog-api-key: $API_KEY" \\
  -H "Content-Type: application/json" \\
  -d @payload.json > response.json`,
      },
    ]
  }

  if (endpoint.path === '/v1/images/generations') {
    const imageBaseUrl = 'https://img.gpt88.cc'
    const ratioSizeModel = usesRatioImageSize(modelId)
    const prompt = ratioSizeModel ? '月光下的竹林小径' : '极简风格的 API 文档站封面'
    const editPrompt = ratioSizeModel
      ? '保留参考图主体，将背景改成月光下的竹林小径'
      : '保留参考图主体，改成极简 API 文档站封面风格'
    const imageParamsJson = ratioSizeModel
      ? `    "size": "1:1",
    "resolution": "1K",
    "n": 1`
      : `    "size": "1024x1024",
    "n": 1`
    const imagePayloadPython = ratioSizeModel
      ? `        "size": "1:1",
        "resolution": "1K",
        "n": 1,`
      : `        "size": "1024x1024",
        "n": 1,`
    const imagePayloadNode = ratioSizeModel
      ? `    size: "1:1",
    resolution: "1K",
    n: 1,`
      : `    size: "1024x1024",
    n: 1,`
    return [
      {
        label: '文生图 cURL',
        lang: 'bash',
        code: `curl ${imageBaseUrl}${endpoint.path} \\
  -H "Authorization: Bearer $GPT88_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelId}",
    "prompt": "${prompt}",
${imageParamsJson}
  }'`,
      },
      {
        label: '文生图 Python',
        lang: 'python',
        code: `import requests

resp = requests.post(
    "${imageBaseUrl}${endpoint.path}",
    headers={
        "Authorization": "Bearer YOUR_GPT88_API_KEY",
        "Content-Type": "application/json",
    },
    json={
        "model": "${modelId}",
        "prompt": "${prompt}",
${imagePayloadPython}
    },
)
print(resp.json())`,
      },
      {
        label: '文生图 Node.js',
        lang: 'typescript',
        code: `const resp = await fetch("${imageBaseUrl}${endpoint.path}", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.GPT88_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "${modelId}",
    prompt: "${prompt}",
${imagePayloadNode}
  }),
});

console.log(await resp.json());`,
      },
      {
        label: '图生图 Python',
        lang: 'python',
        code: `import requests

with open("reference.png", "rb") as f:
    resp = requests.post(
        "${imageBaseUrl}/v1/images/edits",
        headers={
            "Authorization": "Bearer YOUR_GPT88_API_KEY",
        },
        files={
            "image": f,
        },
        data={
            "model": "${modelId}",
            "prompt": "${editPrompt}",
            "size": "1536x1024",
            "quality": "high",
        },
    )
print(resp.json())`,
      },
      {
        label: '图生图 Node.js',
        lang: 'typescript',
        code: `import fs from "node:fs";
import FormData from "form-data";

const form = new FormData();
form.append("model", "${modelId}");
form.append("prompt", "${editPrompt}");
form.append("size", "1536x1024");
form.append("quality", "high");
form.append("image", fs.createReadStream("reference.png"));

const resp = await fetch("${imageBaseUrl}/v1/images/edits", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.GPT88_API_KEY}\`,
    ...form.getHeaders(),
  },
  body: form,
});

console.log(await resp.json());`,
      },
    ]
  }
  if (endpoint.path === '/v1/videos/generations') {
    return [
      {
        label: 'cURL',
        lang: 'bash',
        code: `curl https://img.gpt88.cc${endpoint.path} \\
  -H "Authorization: Bearer $GPT88_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelId}",
    "prompt": "镜头从城市夜景缓缓推近一栋发光的摩天楼",
    "duration": 6,
    "aspect_ratio": "16:9"
  }'`,
      },
      {
        label: 'Python',
        lang: 'python',
        code: `# 视频生成通常是异步任务，先创建作业再轮询
import requests

resp = requests.post(
    "https://img.gpt88.cc${endpoint.path}",
    headers={"Authorization": "Bearer YOUR_GPT88_API_KEY"},
    json={
        "model": "${modelId}",
        "prompt": "镜头从城市夜景缓缓推近一栋发光的摩天楼",
        "duration": 6,
        "aspect_ratio": "16:9",
    },
)
print(resp.json())`,
      },
      {
        label: 'Node.js',
        lang: 'typescript',
        code: `const resp = await fetch(
  "https://img.gpt88.cc${endpoint.path}",
  {
    method: "POST",
    headers: {
      Authorization: \`Bearer \${process.env.GPT88_API_KEY}\`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "${modelId}",
      prompt: "镜头从城市夜景缓缓推近一栋发光的摩天楼",
      duration: 6,
      aspect_ratio: "16:9",
    }),
  },
);
console.log(await resp.json());`,
      },
    ]
  }
  if (endpoint.path === '/v1/audio/transcriptions') {
    return [
      {
        label: 'cURL',
        lang: 'bash',
        code: `curl https://api.gpt88.cc${endpoint.path} \\
  -H "Authorization: Bearer $GPT88_API_KEY" \\
  -F "model=${modelId}" \\
  -F "file=@meeting.mp3" \\
  -F "response_format=verbose_json"`,
      },
      {
        label: 'Python',
        lang: 'python',
        code: `from openai import OpenAI

client = OpenAI(
    base_url="https://api.gpt88.cc",
    api_key="YOUR_GPT88_API_KEY",
)

with open("meeting.mp3", "rb") as f:
    resp = client.audio.transcriptions.create(
        model="${modelId}",
        file=f,
        response_format="verbose_json",
    )
print(resp.text)`,
      },
      {
        label: 'Node.js',
        lang: 'typescript',
        code: `import OpenAI from "openai";
import fs from "node:fs";

const client = new OpenAI({
  baseURL: "https://api.gpt88.cc",
  apiKey: process.env.GPT88_API_KEY,
});

const resp = await client.audio.transcriptions.create({
  model: "${modelId}",
  file: fs.createReadStream("meeting.mp3"),
  response_format: "verbose_json",
});
console.log(resp.text);`,
      },
    ]
  }
  if (endpoint.path === '/v1/embeddings') {
    return [
      {
        label: 'cURL',
        lang: 'bash',
        code: `curl https://api.gpt88.cc${endpoint.path} \\
  -H "Authorization: Bearer $GPT88_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelId}",
    "input": "gpt88.cc 是一个统一 API 网关"
  }'`,
      },
      {
        label: 'Python',
        lang: 'python',
        code: `from openai import OpenAI

client = OpenAI(
    base_url="https://api.gpt88.cc",
    api_key="YOUR_GPT88_API_KEY",
)

resp = client.embeddings.create(
    model="${modelId}",
    input="gpt88.cc 是一个统一 API 网关",
)
print(resp.data[0].embedding[:8])`,
      },
      {
        label: 'Node.js',
        lang: 'typescript',
        code: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "https://api.gpt88.cc",
  apiKey: process.env.GPT88_API_KEY,
});

const resp = await client.embeddings.create({
  model: "${modelId}",
  input: "gpt88.cc 是一个统一 API 网关",
});
console.log(resp.data[0].embedding.slice(0, 8));`,
      },
    ]
  }
  // 默认：chat / completion
  return [
    {
      label: 'cURL',
      lang: 'bash',
      code: `curl https://api.gpt88.cc${endpoint.path} \\
  -H "Authorization: Bearer $GPT88_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelId}",
    "messages": [
      {"role": "user", "content": "用一句话介绍 gpt88.cc"}
    ]
  }'`,
    },
    {
      label: 'Python',
      lang: 'python',
      code: `from openai import OpenAI

client = OpenAI(
    base_url="https://api.gpt88.cc",
    api_key="YOUR_GPT88_API_KEY",
)

resp = client.chat.completions.create(
    model="${modelId}",
    messages=[{"role": "user", "content": "用一句话介绍 gpt88.cc"}],
)
print(resp.choices[0].message.content)`,
    },
    {
      label: 'Node.js',
      lang: 'typescript',
      code: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "https://api.gpt88.cc",
  apiKey: process.env.GPT88_API_KEY,
});

const resp = await client.chat.completions.create({
  model: "${modelId}",
  messages: [{ role: "user", content: "用一句话介绍 gpt88.cc" }],
});
console.log(resp.choices[0].message.content);`,
    },
  ]
}

/* ──────────────────────────────────────────────────────────────────
 * Catalog 加载：
 * 1) 读 snapshot.catalog
 * 2) 丢弃 embedding 分类（任务要求）
 * 3) 按 canonical_name 去重；若同名条目同时有 chat 和 completion，留 chat 那一条
 * 4) 把 completion 单独存在的条目（理论上没有，做保险）转成 chat
 * 5) 套上 featured / capabilities / scenarios / tagline
 * ────────────────────────────────────────────────────────────────── */

type CatalogRow = {
  canonical_name: string
  display_name: string
  category: string
  vendors_count: number
  upstream_samples: string[]
  descriptions_sample: string[]
}

const LOCAL_CATALOG_ROWS: CatalogRow[] = [
  {
    // 2026-12-11 OpenAI 发布 GPT-6.3 Astra；公开 marketplace snapshot 更新后可移除。
    canonical_name: 'gpt-6.3-astra',
    display_name: 'GPT-6.3 Astra',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-6.3-astra'],
    descriptions_sample: ['OpenAI GPT-6.3 Astra 主推模型，支持 1.05M 上下文与原生音视频理解；GPT88 价格、权限和线路以控制台为准。'],
  },
  {
    // 2026-11-12 主推候选补丁：公开目录尚未同步，需以 API Key 实测为准。
    canonical_name: 'gpt-6.2-astra',
    display_name: 'gpt-6.2-astra',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-6.2-astra'],
    descriptions_sample: ['GPT-6.2 Astra 主推候选入口；公开规格、价格、权限和线路尚待 GPT88 控制台确认。'],
  },
  {
    // 2026-11-12 主推候选补丁：公开目录尚未同步，需以 API Key 实测为准。
    canonical_name: 'gpt-6.2-sol',
    display_name: 'gpt-6.2-sol',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-6.2-sol'],
    descriptions_sample: ['GPT-6.2 Sol 主推候选入口；公开规格、价格、权限和线路尚待 GPT88 控制台确认。'],
  },
  {
    // 2026-11-12 Anthropic 官方页面已公开模型 ID，GPT88 路由仍需单独确认。
    canonical_name: 'claude-fable-5-2',
    display_name: 'claude-fable-5-2',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['claude-fable-5-2'],
    descriptions_sample: ['Anthropic Claude Fable 5.2，官方 API 模型 ID 为 claude-fable-5-2；GPT88 可用性、价格和线路以控制台为准。'],
  },
  {
    canonical_name: 'gpt-6-astra',
    display_name: 'gpt-6-astra',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-6-astra'],
    descriptions_sample: ['GPT88 新增主推模型入口，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'gpt-6.1-sol',
    display_name: 'gpt-6.1-sol',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-6.1-sol'],
    descriptions_sample: ['GPT-6.1 Sol 主推模型，官方定位为复杂工作与能力、成本平衡，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'gpt-6.1-terra',
    display_name: 'gpt-6.1-terra',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-6.1-terra'],
    descriptions_sample: ['GPT-6.1 Terra，面向视觉推理、电脑操作和日常专业工作；GPT88 实际价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'gpt-6-sol',
    display_name: 'gpt-6-sol',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-6-sol'],
    descriptions_sample: ['GPT-6 Sol 新上线模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'gpt-6-luna',
    display_name: 'gpt-6-luna',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-6-luna'],
    descriptions_sample: ['GPT-6 Luna 新上线模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    // 2026-09-11 GPT88 上新补丁：等待下一次公开 marketplace snapshot 收录。
    canonical_name: 'deepseek-v4.1-flash',
    display_name: 'deepseek-v4.1-flash',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['deepseek-v4.1-flash'],
    descriptions_sample: ['DeepSeek V4.1 Flash 主推模型，速度与吞吐优先，具体价格、权限和线路以控制台为准。'],
  },
  {
    // 2026-09-08 GPT88 上新补丁：等待下一次公开 marketplace snapshot 收录。
    canonical_name: 'gpt-image-2.5',
    display_name: 'ChatGPT Images 2.5',
    category: 'image',
    vendors_count: 1,
    upstream_samples: ['gpt-image-2.5'],
    descriptions_sample: ['OpenAI ChatGPT Images 2.5，GPT88 同步上线，当前宣传价每张 0.08 元。'],
  },
  {
    // OpenAI Images 2.6 于 2026-11-04 发布；API 正式 ID 为两个变体。
    canonical_name: 'gpt-image-2.6-sunburst',
    display_name: 'GPT-Image-2.6 Sunburst',
    category: 'image',
    vendors_count: 1,
    upstream_samples: ['gpt-image-2.6-sunburst'],
    descriptions_sample: ['GPT-Image-2.6 Sunburst，精度优先的图像生成与编辑路线。'],
  },
  {
    canonical_name: 'gpt-image-2.6-flare',
    display_name: 'GPT-Image-2.6 Flare',
    category: 'image',
    vendors_count: 1,
    upstream_samples: ['gpt-image-2.6-flare'],
    descriptions_sample: ['GPT-Image-2.6 Flare，速度优先的图像生成与编辑路线。'],
  },
  {
    // 2026-09-09 GPT88 变体补丁：公开 marketplace snapshot 更新后可移除。
    canonical_name: 'gpt-image-2.5-flare',
    display_name: 'GPT-Image-2.5 Flare',
    category: 'image',
    vendors_count: 1,
    upstream_samples: ['gpt-image-2.5-flare'],
    descriptions_sample: ['GPT-Image-2.5 Flare，速度优先，适合日常出图、SNS、网页素材和批量生成。'],
  },
  {
    // 2026-09-09 GPT88 变体补丁：公开 marketplace snapshot 更新后可移除。
    canonical_name: 'gpt-image-2.5-sunburst',
    display_name: 'GPT-Image-2.5 Sunburst',
    category: 'image',
    vendors_count: 1,
    upstream_samples: ['gpt-image-2.5-sunburst'],
    descriptions_sample: ['GPT-Image-2.5 Sunburst，精度优先，适合广告图、产品图、复杂编辑和最终交付。'],
  },
  {
    canonical_name: 'grok-4.6',
    display_name: 'grok-4.6',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['grok-4.6'],
    descriptions_sample: ['xAI Grok 4.6 主推模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'gpt-5.6-sol',
    display_name: 'gpt-5.6-sol',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-5.6-sol'],
    descriptions_sample: ['OpenAI GPT-5.6 Sol 预览系列模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'gpt-5.6-terra',
    display_name: 'gpt-5.6-terra',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-5.6-terra'],
    descriptions_sample: ['OpenAI GPT-5.6 Terra 预览系列模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'gpt-5.6-luna',
    display_name: 'gpt-5.6-luna',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gpt-5.6-luna'],
    descriptions_sample: ['OpenAI GPT-5.6 Luna 预览系列模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'claude-fable-5',
    display_name: 'claude-fable-5',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['claude-fable-5'],
    descriptions_sample: ['Anthropic 新上 Claude Fable 5，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'gemini-3.8-flash',
    display_name: 'gemini-3.8-flash',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['gemini-3.8-flash'],
    descriptions_sample: ['Google Gemini 3.8 Flash 主推模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'claude-fable-5-1',
    display_name: 'claude-fable-5-1',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['claude-fable-5-1'],
    descriptions_sample: ['Anthropic Claude Fable 5.1 主推模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'claude-opus-5-5',
    display_name: 'claude-opus-5-5',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['claude-opus-5-5'],
    descriptions_sample: ['Anthropic Claude Opus 5.5 主推模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    // 2026-10-08 GPT88 上新补丁：等待下一次公开 marketplace snapshot 收录。
    canonical_name: 'claude-haiku-5-5',
    display_name: 'claude-haiku-5-5',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['claude-haiku-5-5'],
    descriptions_sample: ['Anthropic Claude Haiku 5.5 主推模型，低延迟与高吞吐定位，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'claude-opus-4-8',
    display_name: 'claude-opus-4-8',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['claude-opus-4-8'],
    descriptions_sample: ['gpt88.cc 新上主推模型，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'kimi-k3',
    display_name: 'kimi-k3',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['kimi-k3'],
    descriptions_sample: ['Moonshot Kimi K3 旗舰模型，支持 1M-token 上下文、长周期编程、知识工作和工具调用，具体价格、权限和线路以控制台为准。'],
  },
  {
    canonical_name: 'kimi-k3.1-pro',
    display_name: 'Kimi K3.1 Pro',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['kimi-k3.1-pro'],
    descriptions_sample: ['Moonshot Kimi K3.1 Pro 旗舰模型；GPT88 可用性、价格与权限以控制台为准。'],
  },
  {
    canonical_name: 'glm-5.3-flash',
    display_name: 'GLM-5.3-Flash',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['glm-5.3-flash'],
    descriptions_sample: ['Z.ai GLM-5.3-Flash 原生多模态与高效率模型；GPT88 可用性、价格与权限以控制台为准。'],
  },
  {
    canonical_name: 'qwen3.8-max-preview',
    display_name: 'Qianwen3.8Max',
    category: 'chat',
    vendors_count: 1,
    upstream_samples: ['qwen3.8-max-preview'],
    descriptions_sample: ['通义千问 Qianwen3.8Max Preview 主推模型，具体价格、权限和线路以控制台为准。'],
  },
]

function buildCatalog(): ModelEntry[] {
  const rows = (snapshot.catalog as CatalogRow[]).concat(LOCAL_CATALOG_ROWS)
  // 分组：(canonical_name) → array of rows
  const byName = new Map<string, CatalogRow[]>()
  for (const r of rows) {
    if (r.category === 'embedding') continue
    const list = byName.get(r.canonical_name) ?? []
    list.push(r)
    byName.set(r.canonical_name, list)
  }

  const entries: ModelEntry[] = []
  for (const [, list] of byName) {
    // 优先选 chat，其次 image/video/audio，最后 completion
    const priority: Record<string, number> = {
      chat: 0,
      image: 1,
      video: 2,
      audio: 3,
      completion: 4,
    }
    list.sort(
      (a, b) => (priority[a.category] ?? 9) - (priority[b.category] ?? 9),
    )
    const picked = list[0]
    // completion 暂归入 chat
    const normalizedCategory: ModelCategory =
      picked.category === 'completion' ? 'chat' : (picked.category as ModelCategory)
    const slug = canonicalToSlug(picked.canonical_name)
    const apiModelId = apiModelIdFromRow(picked)
    const featured = (FEATURED_SLUGS as readonly string[]).includes(slug)
    /*
     * 注意：detail 的查找解耦了 featured 标记。
     * FEATURED_SLUGS 控制"是否进入主推置顶位"，FEATURED_DETAILS 字典则覆盖
     * "是否有人工运营的能力 / 场景 / tagline"——后者范围比前者大（22 vs 8），
     * 所以这里**总是**按 slug 查表，无论 featured。命中即用人工文案，
     * 未命中走下面的回退分支。
     */
    const detail = FEATURED_DETAILS[slug]
    const longTailDetail = buildLongTailDetail({
      slug,
      modelId: apiModelId,
      name: picked.display_name,
      provider: detail?.provider ?? inferProvider(picked.canonical_name, picked.display_name),
      category: normalizedCategory,
      endpoint: endpointForModel(picked.category, apiModelId),
    })

    const provider = detail?.provider ?? inferProvider(picked.canonical_name, picked.display_name)
    /*
     * tagline 兜底逻辑（Human msg-20260509-4q7t82）：
     * 1) 命中 FEATURED_DETAILS → 用人工写的 detail.tagline
     * 2) 否则 inferProvider 命中（非"未知"，且不是 display_name 兜底）→
     *    用 `${provider} ${display_name} · ${CATEGORY} 模型`
     * 3) 否则用 `${CATEGORY} 模型 · ${provider}` 兜底
     *
     * 不再使用 descriptions_sample[0] 截 60 字作 tagline——
     * subrouter 上 vendor 写的 description 噪声较大（如「不降智，延迟低，plus 号池」），
     * 把它当成 tagline 会污染列表卡片可读性。原始数据仍保留在
     * ModelEntry.descriptionsSample 里，留给后续可能的「上游卖点」展示用。
     */
    const inferred = inferProvider(picked.canonical_name)
    const inferredHit = inferred !== '未知' && inferred !== picked.display_name
    const upper = normalizedCategory.toUpperCase()
    const longTailTagline = inferredHit
      ? `${provider} ${picked.display_name} · ${upper} 模型`
      : `${upper} 模型 · ${provider}`
    const tagline = detail?.tagline ?? longTailTagline

    const endpoint = endpointForModel(picked.category, apiModelId)
    entries.push({
      slug,
      name: picked.display_name,
      modelId: apiModelId,
      provider,
      category: normalizedCategory,
      featured,
      tagline,
      capabilities: detail?.capabilities ?? [],
      scenarios: detail?.scenarios ?? [],
      overview: detail?.overview ?? longTailDetail.overview,
      whenToUse: detail?.whenToUse ?? longTailDetail.whenToUse,
      integrationNotes: detail?.integrationNotes ?? longTailDetail.integrationNotes,
      caveats: detail?.caveats ?? longTailDetail.caveats,
      vendorsCount: list.reduce((sum, r) => sum + r.vendors_count, 0),
      endpoint,
      examples: buildExamples(apiModelId, endpoint),
      descriptionsSample: picked.descriptions_sample,
    })
  }
  return entries
}

export const MODELS: ModelEntry[] = buildCatalog()

type LocalizedModelDetail = Pick<
  ModelEntry,
  'tagline' | 'capabilities' | 'scenarios' | 'overview' | 'whenToUse' | 'integrationNotes' | 'caveats'
>

const ENGLISH_MODEL_DETAILS: Partial<Record<string, LocalizedModelDetail>> = {
  'gpt-6-3-astra': {
    tagline: 'OpenAI GPT-6.3 Astra for coding, visual design, professional work, native audio/video understanding, and persistent tasks.',
    capabilities: ['1.05M context', '128K max output', 'Native audio/video understanding', 'Persistent mode', 'Coding and visual design'],
    scenarios: ['Complex coding and migration', 'Visual design and frontend', 'Video and animation', 'Finance and legal analysis', 'Long-running agents'],
    overview: [
      'OpenAI released GPT-6.3 Astra on December 11, 2026. The API model ID is gpt-6.3-astra. OpenAI positions it as its strongest model for coding, visual design, and analysis, with an emphasis on moving from design concepts to working software that follows project conventions and tests its changes.',
      'The developer model page lists a 1,050,000-token context window and 128,000 maximum output tokens. Inputs are text, image, and audio; output is text. The knowledge cutoff is May 18, 2026. Standard pricing is $8 per million input tokens, $0.40 for cached input, and $40 for output; inputs above 272,000 tokens use long-context rates.',
      'ChatGPT and Codex also expose native audio/video understanding and a persistent mode for long-running, self-checking work. Persistent mode can consume substantially more tokens; the API version is in beta and limited to 24 hours per request.',
      'GPT88 availability, routing, and billing must be confirmed in the current console and with GET /v1/models. OpenAI pricing and product availability are not a commitment for GPT88 routes.',
    ],
    whenToUse: [
      'Turn a design or requirement into a working frontend, application, or visual concept',
      'Handle large code migrations while following project conventions and running tests',
      'Interpret speech, music, background sound, motion, and audio-visual alignment',
      'Produce video/animation, 3D, financial analysis, or research deliverables over longer runs',
      'Compare it with GPT-6.2 Astra, Claude Fable 5.2, or an existing production model on fixed tasks',
    ],
    integrationNotes: [
      'Use the GPT88 OpenAI-compatible base URL and set model to gpt-6.3-astra; call GET /v1/models first to confirm access for the current API key.',
      'Validate plain text, image/audio input, streaming, tools, long context, and persistent tasks separately; audio and video support can differ by product and endpoint.',
      'Set maximum runtime, token budget, checkpoints, and a human stop condition for persistent jobs; do not treat the 24-hour beta cap as a default runtime.',
    ],
    caveats: [
      'OpenAI pricing, context, and modalities do not determine GPT88 route pricing or capabilities. Confirm permissions, pricing, rate limits, and availability in the GPT88 console.',
      'The developer model page lists text, image, and audio inputs. How ChatGPT/Codex audio/video understanding maps to API inputs and limits should be verified against current API documentation and tests.',
      'Inputs above 272K tokens trigger long-context pricing; persistent mode uses more tokens and the API beta caps each request at 24 hours.',
      'Vendor-reported benchmarks are not an independent reproduction or a guarantee for GPT88 routes. Evaluate quality, latency, cost, and stability on a fixed workload before rollout.',
      'Safety evaluations classify cybersecurity as Critical and biological/chemical and AI self-improvement as High; high-risk uses still require human review.',
    ],
  },
  'gpt-6-astra': {
    tagline: 'GPT88 featured GPT-6 Astra route for complex reasoning, coding agents, and high-value production workflows.',
    capabilities: ['GPT-6 Astra', 'Complex reasoning', 'Code and tool use', 'Structured output', 'Long-running agents'],
    scenarios: ['Complex coding', 'Research and analysis', 'Multi-step agents', 'High-value production tasks', 'Technical design and review'],
    overview: [
      'GPT-6 Astra is now the first model in the GPT88 featured lineup. The current public model square lists it in the “PRO” GPT-Codex-PRO group with an OpenAI platform label; this describes the current route grouping, not a capability guarantee.',
      'Its featured positioning is best evaluated on complex reasoning, code understanding and generation, technical research, structured output, and multi-step agent tasks. Pay particular attention to goal retention, tool selection, result checking, and recovery across long workflows.',
      'The model page does not hardcode dynamic context, limits, tools, vision support, or pricing. Confirm the current API key access with GET /v1/models and the GPT88 console.',
      'As of September 5, 2026, the public GPT88 model square returns a gpt-6-astra entry, but no independently verifiable official benchmark scores are published in this documentation. This page therefore provides a capability hypothesis and reproducible evaluation plan instead of invented scores.',
    ],
    whenToUse: [
      'Handle complex requirements, technical plans, codebases, and multi-turn reasoning',
      'Run agents that call tools, inspect results, and progress through multiple stages',
      'Produce high-quality structured output, code reviews, or research analysis',
      'Compare it against grok-4.6, gpt-5.6-sol, and gpt-5.6-terra on a fixed workload',
      'Use it for high-value work where access and stability can be validated first',
    ],
    integrationNotes: [
      'Use the GPT88 OpenAI-compatible base URL and set model to gpt-6-astra after confirming the exact model ID in the console.',
      'Call GET /v1/models before sending production traffic, then start with a minimal non-streaming request.',
      'Enable plain text, structured output, streaming, tools, and long context progressively, recording success rates and error types at each step.',
      'For agent tasks, keep the tool schema, permissions, initial context, and acceptance criteria fixed; do not conflate model quality with harness or tool permissions.',
    ],
    caveats: [
      'The current public model square returns gpt-6-astra, but access, group, quota, pricing, limits, and routes may differ by API key.',
      'No independently verifiable official benchmark scores are published in this documentation. Capability labels describe positioning and an evaluation design, not universal performance guarantees.',
      'Keep a validated fallback route until the model passes your own quality, latency, cost, and reliability checks.',
      'High-risk code, database, payment, permission, and production actions still require independent review, deterministic tests, and human authorization.',
    ],
  },
  'gpt-6-1-sol': {
    tagline: 'GPT88 featured GPT-6.1 Sol for complex work with a balance of capability and cost.',
    capabilities: ['GPT-6.1 Sol', 'Complex work', 'Capability and cost balance', 'Near-Astra positioning'],
    scenarios: ['Complex tasks', 'Quality and cost comparisons', 'Fixed-workload evaluations', 'High-value workflows'],
    overview: [
      'OpenAI positions GPT-6.1 Sol for complex work and recommends it to balance intelligence and cost, describing near-Astra performance at a lower cost. This is provider positioning, not an independent benchmark result or a performance guarantee for a specific GPT88 route.',
      'Compare it with gpt-6-astra, gpt-6-sol, or your current default on representative fixed tasks, tracking task success, latency, and actual usage.',
      'This page does not hardcode dynamic context, limits, tools, or pricing. Confirm current access through GET /v1/models and the GPT88 console.',
    ],
    whenToUse: [
      'Handle complex work while evaluating a balance between capability and cost',
      'Compare it with gpt-6-astra, gpt-6-sol, or your current default on a fixed workload',
      'Measure output quality, latency, and actual usage on representative complex tasks',
      'Validate a new model first in a measurable workflow with a fallback route',
    ],
    integrationNotes: [
      'Use the GPT88 OpenAI-compatible base URL and set model to gpt-6.1-sol.',
      'Call GET /v1/models to confirm that the current API key can access gpt-6.1-sol before sending a minimal non-streaming request.',
      'Compare success rates, latency, errors, and actual usage using fixed prompts, samples, and acceptance criteria. Confirm endpoint and parameter support against GPT88 integration docs and a live test.',
    ],
    caveats: [
      'OpenAI’s near-Astra and lower-cost description is provider positioning, not an independent evaluation or a guarantee of performance or cost on GPT88 routes.',
      'The current local backend catalog has not synced this model. Access, groups, quota, pricing, limits, and routes are determined by the GPT88 console and API key.',
      'Keep a validated fallback route until the model passes your own quality, latency, cost, and reliability checks.',
    ],
  },
  'gpt-6-1-terra': {
    tagline: 'GPT-6.1 Terra for visual reasoning, computer use, and everyday professional work.',
    capabilities: ['Visual reasoning', 'Computer use', 'Image understanding', 'Code and tool use', 'Natural writing'],
    scenarios: ['Image and technical-drawing analysis', 'Desktop app automation', 'Image-to-catalog matching', 'Everyday writing and editing', 'High-volume professional work'],
    overview: [
      'OpenAI describes GPT-6.1 Terra as a fast, efficient model for visual reasoning, precise computer use, and clear, natural writing. Its examples include matching product photos to catalog entries, interpreting technical drawings, acting on application screens, and drafting or revising text.',
      'The OpenAI API catalog lists a 1.05M context window, 128K maximum output, image input, text input and output, and reasoning effort from none to max. OpenAI standard API prices are $1 per million input tokens and $5 per million output tokens; GPT88 pricing and available specifications are set by its console.',
      'OpenAI reports that Terra scored 15 percentage points above GPT-5.6 Terra on Agents’ Last Exam at medium reasoning effort at about one-third the cost, and scored 50.3% on Terminal-Bench 4.0 at max effort. These are provider-reported results, not independent evaluations or guarantees for GPT88 routes.',
    ],
    whenToUse: [
      'Understand images, product photos, interfaces, or technical drawings',
      'Complete multi-step tasks in desktop or application interfaces',
      'Handle everyday professional work, drafting, and editing',
      'Evaluate the balance of quality, speed, and cost on visual and computer-use tasks',
    ],
    integrationNotes: [
      'Use the GPT88 OpenAI-compatible API and set the request model to gpt-6.1-terra.',
      'OpenAI lists /v1/responses and /v1/chat/completions; tool calling requires the Responses API. Confirm which endpoints, tools, and parameters the current GPT88 API key can use.',
      'The OpenAI API supports reasoning.effort values none, low, medium, high, xhigh, and max. Confirm route support with the GPT88 console or a minimal request.',
    ],
    caveats: [
      'The $1/$5 per million token rates are OpenAI standard API prices, not GPT88 prices. Check GPT88 billing, access, quota, rate limits, and routes in the console.',
      'Published benchmark figures are provider-reported and may not reproduce with GPT88 routes, prompts, or tool environments.',
      'Access, groups, quota, pricing, rate limits, and available routes may vary by API key.',
    ],
  },
  'gpt-6-sol': {
    tagline: 'New GPT88 featured GPT-6 Sol route for complex coding, deep reasoning, and long-running agent workflows.',
    capabilities: ['GPT-6 Sol', 'Complex reasoning', 'Code and tool use', 'Agent workflows', 'Long-running execution'],
    scenarios: ['Complex coding', 'Code review', 'Research and analysis', 'Multi-step agents', 'High-value production tasks'],
    overview: [
      'GPT-6 Sol is the complex-work route in OpenAI’s latest GPT-6 family, intended for deeper reasoning, code understanding, tool use, and multi-stage execution.',
      'GPT88 has added GPT-6 Sol to the featured lineup so developers can evaluate complex coding, research, and agent workflows through the same OpenAI-compatible integration.',
      'This page does not hardcode dynamic context, limits, tools, vision support, or pricing. Confirm the current API key access with GET /v1/models and the GPT88 console.',
    ],
    whenToUse: [
      'Handle complex code generation, refactoring, debugging, and code review',
      'Run agents that call tools, inspect results, and progress through multiple stages',
      'Produce technical plans, research analysis, and high-quality structured output',
      'Compare it with gpt-6-astra, gpt-6-luna, or a validated fallback on a fixed workload',
      'Use it for high-value work where access, stability, latency, and usage can be validated first',
    ],
    integrationNotes: [
      'Use the GPT88 OpenAI-compatible base URL and set model to gpt-6-sol.',
      'Call GET /v1/models to confirm that the current API key can access gpt-6-sol before sending a minimal non-streaming request.',
      'Enable plain text, structured output, streaming, tools, and long context progressively while recording success rates and error types.',
      'For agent tasks, keep the tool schema, permissions, initial context, and acceptance criteria fixed; do not conflate model quality with harness or tool permissions.',
    ],
    caveats: [
      'gpt-6-sol is a newly launched model and the current local backend catalog has not synced it yet. Access, groups, quota, pricing, limits, and routes are determined by the GPT88 console and API key.',
      'Keep a validated fallback route until the model passes your own quality, latency, cost, and reliability checks.',
      'High-risk code, database, payment, permission, and production actions still require independent review, deterministic tests, and human authorization.',
    ],
  },
  'gpt-6-luna': {
    tagline: 'New GPT88 featured GPT-6 Luna route for frequent, focused, and cost-sensitive model calls.',
    capabilities: ['GPT-6 Luna', 'Fast response positioning', 'Focused tasks', 'High-frequency use', 'Agent subtasks'],
    scenarios: ['High-frequency chat', 'Classification and extraction', 'Lightweight coding help', 'Content rewriting', 'Agent subtasks'],
    overview: [
      'GPT-6 Luna is the lightweight-work route in OpenAI’s latest GPT-6 family, intended for bounded tasks where latency and cost control matter.',
      'It is a practical candidate for everyday chat, classification, extraction, content processing, and bounded agent steps. Compare GPT-6 Astra or GPT-6 Sol for deeper reasoning and long-running execution.',
      'This page does not hardcode dynamic context, limits, tools, vision support, or pricing. Confirm the current API key access with GET /v1/models and the GPT88 console.',
    ],
    whenToUse: [
      'Use it for frequent, latency-sensitive chat or support requests',
      'Run bounded classification, extraction, rewriting, routing, and summarization tasks',
      'Assign lightweight coding assistance or preprocessing to it as an agent step',
      'Balance quality, latency, and cost on a representative production workload',
      'Compare it with gpt-6-astra, gpt-6-sol, or your current default model on a fixed workload',
    ],
    integrationNotes: [
      'Use the GPT88 OpenAI-compatible base URL and set model to gpt-6-luna.',
      'Call GET /v1/models to confirm that the current API key can access gpt-6-luna before sending a minimal non-streaming request.',
      'Validate non-streaming and streaming first, then enable structured output, tools, and batch workloads as needed.',
      'Record first-token latency, end-to-end latency, success rate, retries, and actual usage instead of inferring speed or cost from the model name.',
    ],
    caveats: [
      'gpt-6-luna is a newly launched model and the current local backend catalog has not synced it yet. Access, groups, quota, pricing, limits, and routes are determined by the GPT88 console and API key.',
      'A lightweight positioning does not guarantee lower latency or cost for every prompt, concurrency level, or route. Test representative workloads.',
      'New-model behavior and parameter support can change after launch. Start with a staged rollout before changing all production traffic.',
      'Payment, permissions, production writes, and other high-risk actions still require independent checks, isolation, and human authorization.',
    ],
  },
  'deepseek-v4-1-flash': {
    tagline: 'GPT88 featured DeepSeek V4.1 Flash route for fast, high-throughput chat, coding help, and agent subtasks.',
    capabilities: ['Low-latency positioning', 'Bilingual workflows', 'Coding assistance', 'Streaming', 'Tool use'],
    scenarios: ['High-frequency chat', 'Support and ticketing', 'Code completion', 'Agent subtasks', 'Batch text processing'],
    overview: [
      'DeepSeek V4.1 Flash is a newly promoted DeepSeek route in GPT88, positioned around speed, throughput, and efficient everyday workloads.',
      'It is a practical candidate for high-frequency chat, coding assistance, classification, extraction, content processing, and bounded agent subtasks. Compare a stronger model for deeper reasoning or complex long-document work.',
      'This page describes GPT88 catalog positioning and does not hardcode dynamic context, pricing, limits, tools, or SLA. Confirm availability with the console and GET /v1/models for the current API key.',
    ],
    whenToUse: [
      'Use it for low-latency, high-throughput chat and support requests',
      'Use it for code completion, explanations, lightweight review, and developer assistance',
      'Assign classification, extraction, rewriting, and routing to it as bounded agent steps',
      'Process Chinese, English, or bilingual text in frequent batch workflows',
      'Compare it with DeepSeek V4 Pro and your current default on a fixed workload before rollout',
    ],
    integrationNotes: [
      'Use the GPT88 OpenAI-compatible base URL https://api.gpt88.cc and set model to deepseek-v4.1-flash.',
      'Call GET /v1/models first, then send a minimal POST /v1/chat/completions request to confirm access.',
      'Validate non-streaming, streaming, tool calls, timeouts, and retries separately; record first-token latency, end-to-end latency, success rate, and usage.',
      'Keep DeepSeek V4 Pro or another validated model as an escalation and fallback route for complex or high-risk work.',
    ],
    caveats: [
      'Flash describes a speed-first position; it does not guarantee lower latency for every prompt, concurrency level, or route. Test representative workloads.',
      'Availability, pricing, context, rate limits, routes, tools, and final charges are determined by the current GPT88 console and API key.',
      'New-model behavior and parameter support can change after launch. Start with a staged rollout before changing all production traffic.',
      'Payment, permissions, production writes, and other high-risk actions still require independent checks, isolation, and human authorization.',
    ],
  },
  'grok-4-6': {
    tagline: 'GPT88 featured Grok route for coding agents, bug investigation, and long-running tool workflows.',
    capabilities: ['Coding agents', 'Bug investigation', 'Long-running execution', 'Interactive and visual tasks'],
    scenarios: ['Codebase analysis', 'Terminal tool use', 'Complex debugging', 'Frontend and interaction prototypes'],
    overview: [
      'Grok 4.6 is currently featured in the GPT88 catalog for coding, bug investigation, long-running agents, and complex tool workflows.',
      'The GPT88 review summary records an Artificial Analysis Intelligence Index score of 61, Terminal-Bench v2.1 at 88.4%, and GDPval-AA v2 Elo at 1753. These are third-party notes dated August 13, 2026, not official GPT88 performance guarantees.',
      'If a task requires the model to run commands, inspect results, repair issues, and continue across multiple stages, Grok 4.6 is a useful candidate for a workload-specific evaluation.',
    ],
    whenToUse: [
      'Analyze codebases, investigate bugs, repair tests, and make multi-file engineering changes',
      'Run long-running agent workflows with repeated tool calls, terminal operations, and failure recovery',
      'Prototype interactive webpages, visual interfaces, and ambitious frontend workflows',
      'Compare an execution-quality route with the lower-cost DeepSeek V4 Pro path on the same task set',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to grok-4.6 in OpenAI-compatible requests.',
      'Call GET /v1/models to confirm that the current API key can access grok-4.6 before adding tools, long context, or streaming.',
      'Keep the codebase, prompts, tool permissions, and acceptance criteria fixed while recording success rate, end-to-end time, rework, and actual usage.',
      'If a client model picker does not list Grok 4.6, use its custom model ID option with the OpenAI-compatible configuration.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, permissions, and tool support are determined by the current GPT88 console configuration.',
      'Public benchmark results depend on model versions, prompts, tools, timeouts, and scoring implementations; they should not be treated as a direct business success-rate forecast.',
      'Long-running agents still require code review, permission isolation, tests, logs, and human acceptance. A task completing once is not the same as production readiness.',
      'Use a staged rollout and keep a validated fallback model route until the behavior is established on your own workload.',
    ],
  },
  'gemini-3-8-flash': {
    tagline:
      'Featured Google Flash route for low-latency interaction, multimodal understanding, and high-frequency agent subtasks.',
    capabilities: ['Low-latency positioning', 'Multimodal understanding', 'Structured output', 'Tool use'],
    scenarios: ['Real-time assistants', 'Image Q&A', 'Information extraction', 'Agent subtasks'],
    overview: [
      'Gemini 3.8 Flash is represented in the current GPT88 featured catalog as a Google Flash route for responsive, high-frequency, and multimodal workflows.',
      'It can serve as a fast routing layer for intent detection, extraction, tool selection, content triage, and intermediate agent steps while harder work escalates to a stronger model.',
      'The Flash label is catalog positioning rather than a fixed latency or cost guarantee. Measure it with your prompts, concurrency, payload sizes, and selected route.',
    ],
    whenToUse: [
      'Build interactive assistants where first-token and end-to-end latency matter',
      'Evaluate image Q&A, multimodal extraction, and visual content triage',
      'Handle intent detection, tool selection, field extraction, and result formatting inside an agent workflow',
      'Process frequent, short-context, and cost-sensitive requests',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to gemini-3.8-flash in OpenAI-compatible requests.',
      'Call GET /v1/models, then send a minimal POST /v1/chat/completions request to confirm access for the current API key.',
      'Start multimodal testing with text or one image, then add multi-turn context, tools, and streaming separately so format errors remain diagnosable.',
      'Use it as a fast routing layer and keep an escalation path to a Pro or other higher-capability model for long, difficult reasoning.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, vision support, and tool support are determined by the current GPT88 console configuration.',
      'Flash positioning does not guarantee low latency for every request; image size, context length, tool count, and upstream load affect response time.',
      'Test multimodal and structured-output behavior independently instead of inferring all features from a successful text-only request.',
      'Before rollout, record success rate, time to first token, end-to-end latency, retries, and usage, and keep a quality-focused fallback route.',
    ],
  },
  'qwen3-8-max-preview': {
    tagline: 'Qianwen3.8Max, a promoted Qwen route for Chinese understanding, complex reasoning, coding, and enterprise agents.',
    capabilities: ['Chinese understanding', 'Complex reasoning', 'Code generation', 'Function calling'],
    scenarios: ['Chinese enterprise assistants', 'Software development', 'Knowledge-base Q&A', 'Multi-step agents'],
    overview: [
      'Qianwen3.8Max is a newly promoted Qwen preview model in the GPT88 catalog. Its standard model ID is qwen3.8-max-preview; confirm any GPT88 alias in GET /v1/models.',
      'It is intended for Chinese-first complex tasks, code generation, knowledge work, structured output, and multi-step agent workflows.',
    ],
    whenToUse: [
      'Use it for Chinese customer support, enterprise assistants, knowledge-base Q&A, and content generation',
      'Evaluate it on code understanding, code generation, and structured-output tasks',
      'Use it when tool calls, function calling, and multi-turn planning are part of the workflow',
      'Prioritize it when evaluating a higher-capability Qwen route',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to qwen3.8-max-preview in OpenAI-compatible requests.',
      'Call GET /v1/models and then send a minimal POST /v1/chat/completions request to confirm access for the current API key.',
      'Use an OpenAI SDK, cURL, ChatBox, Cursor, Claude Code, Codex, or another compatible client according to that client\'s protocol settings.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, tool support, and permissions are determined by the current GPT88 console configuration.',
      'Prefer the standard model ID qwen3.8-max-preview. If it is absent from /v1/models, check account access, route availability, or a GPT88-specific alias first.',
      'Evaluate Chinese business samples, code samples, and tool-calling workloads before a production rollout.',
    ],
  },
  'deepseek-v4-pro': {
    tagline: 'DeepSeek V4 Pro, a full-capability open-model route for long-context work, code, and tool calling.',
    capabilities: ['Long context', 'Function calling', 'Bilingual workflows', 'Code generation'],
    scenarios: ['Coding assistants', 'General agents', 'Long documents', 'Chinese-first products'],
    overview: [
      'DeepSeek V4 Pro is positioned as the fuller-capability model in the DeepSeek V4 family available in the GPT88 catalog.',
      'It is a practical candidate for teams that want Chinese and bilingual workflows, code generation, and tool-enabled tasks through an OpenAI-compatible API.',
    ],
    whenToUse: [
      'Use it for long-document processing, coding assistants, and general agent workflows',
      'Evaluate it for Chinese-first or bilingual applications',
      'Compare it when you want an open-model route with stronger capability than a lightweight chat tier',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to deepseek-v4-pro in OpenAI-compatible requests.',
      'Start with GET /v1/models and a minimal /v1/chat/completions request to confirm access for the current API key.',
      'Evaluate the same representative prompts against DeepSeek V4 Flash and your current default model before changing production routing.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, and tool support are determined by the current GPT88 console configuration.',
      'Use a staged rollout and measure quality, latency, errors, and usage before making it a production default.',
    ],
  },
  'deepseek-v4-flash': {
    tagline: 'DeepSeek V4 Flash, a lower-latency and cost-aware open-model route for frequent chat and agent subtasks.',
    capabilities: ['Lower-latency positioning', 'Bilingual workflows', 'Function calling', 'Streaming responses'],
    scenarios: ['Customer support', 'Content generation', 'Agent subtasks', 'High-frequency requests'],
    overview: [
      'DeepSeek V4 Flash is positioned as the faster, more cost-aware option in the DeepSeek V4 family available in the GPT88 catalog.',
      'It is a useful starting point for frequent chat, content generation, lightweight agent tasks, and Chinese or bilingual workflows.',
    ],
    whenToUse: [
      'Use it for customer support, content generation, and high-frequency short requests',
      'Assign it bounded agent subtasks such as classification, extraction, or tool selection',
      'Compare it when latency and usage cost matter more than maximum reasoning depth',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to deepseek-v4-flash in OpenAI-compatible requests.',
      'Begin with a minimal chat completion, then validate streaming, function calling, retries, and timeout behavior separately.',
      'Route longer or more complex code and document tasks to DeepSeek V4 Pro or another higher-capability model after evaluation.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, and tool support are determined by the current GPT88 console configuration.',
      'Do not use a lower-latency tier as the only model for high-risk decisions or complex engineering work without workload-specific testing.',
    ],
  },
  'gpt-5-6-sol': {
    tagline:
      'Quality-first tier in the GPT-5.6 preview family for demanding reasoning, multi-tool agents, and high-value production work.',
    capabilities: [
      'GPT-5.6 preview',
      'Complex reasoning',
      'Tool use',
      'Multimodal workflows',
    ],
    scenarios: [
      'Advanced agent workflows',
      'Complex software engineering',
      'Research and analysis',
      'Long-running automation',
    ],
    overview: [
      'GPT-5.6 Sol is the quality-first tier in the GPT-5.6 preview family represented in the current GPT88 catalog.',
      'It is intended for complex reasoning, long-running agents, difficult software work, and research tasks where output quality matters more than minimum latency or cost.',
      'This page summarizes the current catalog positioning without treating third-party commentary as an official capability, availability, or pricing commitment.',
    ],
    whenToUse: [
      'Choose it when quality and task-completion reliability matter more than the lowest latency or cost',
      'Evaluate it for multi-step planning, large codebases, long-document research, or multi-tool agent work',
      'Use it to test GPT-5.6 preview behavior in an existing OpenAI-compatible SDK, Cursor, Codex CLI, or internal agent',
      'Start with a small set of high-value tasks to measure the upper end of the GPT-5.6 family',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to gpt-5.6-sol in OpenAI-compatible requests.',
      'Call GET /v1/models or check the console before sending traffic, because model access can differ by API key and route.',
      'Compare Sol, Terra, GPT-5.5, and GPT-5.4 on the same representative evaluation set before changing a default model.',
      'For agent workflows, validate a minimal non-streaming request first, then add streaming, tools, structured output, and multi-turn context one feature at a time.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, vision support, and tool support are determined by the current GPT88 console configuration.',
      'GPT-5.6 Sol is a preview model. Behavior, availability, and supported parameters may change, so use a staged rollout instead of replacing every production default at once.',
      'For frequent short requests such as classification, summaries, and routing, compare Terra, Luna, or a mini-tier model before choosing Sol.',
      'Validate quality, latency, failure modes, and usage on your own workload before expanding production traffic.',
    ],
  },
  'gpt-5-6-terra': {
    tagline:
      'Balanced tier in the GPT-5.6 preview family for production assistants, SaaS integrations, and routine agent workflows.',
    capabilities: [
      'GPT-5.6 preview',
      'Function calling',
      'Structured output',
      'Streaming responses',
    ],
    scenarios: [
      'Product default candidate',
      'SaaS integrations',
      'Workflow automation',
      'Multi-turn assistants',
    ],
    overview: [
      'GPT-5.6 Terra is the balanced tier in the GPT-5.6 preview family represented in the current GPT88 catalog.',
      'Its positioning favors routine product integration, SaaS assistants, internal workflows, and multi-turn conversations rather than using the highest tier for every request.',
      'Actual parameter support, model access, latency, and usage charges remain dynamic and should be verified in the GPT88 console.',
    ],
    whenToUse: [
      'Use it when a lightweight model is not strong enough but the highest tier is unnecessary for every request',
      'Evaluate it for OpenAI-compatible SDKs, tool calls, structured output, and streaming in normal business workflows',
      'Consider it as a default candidate for support, knowledge-base, content, and internal-assistant applications',
      'Use a representative evaluation set when comparing it with GPT-5.5, GPT-5.4, Sol, or Luna',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to gpt-5.6-terra in OpenAI-compatible requests.',
      'A practical routing design is Terra for the default path, Sol for difficult escalations, and Luna for frequent lightweight work.',
      'Cursor, OpenCode, Codex CLI, ChatBox, and internal services can use the same OpenAI-compatible configuration while changing only the model ID.',
      'Call GET /v1/models before rollout and record quality, latency, errors, and usage against a fixed evaluation set.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, and feature support are determined by the current GPT88 console configuration.',
      'GPT-5.6 Terra is a preview model. Supported behavior and parameters may change, so introduce it through a monitored canary or staged rollout.',
      'Do not route requests from the model name alone; account for task complexity, failure cost, latency targets, and budget.',
      'If tool calls or structured output are unreliable on a workload, simplify the prompt and tool set before testing an escalation to Sol.',
    ],
  },
  'gpt-5-6-luna': {
    tagline:
      'Lightweight tier in the GPT-5.6 preview family for frequent short requests, preprocessing, classification, and agent subtasks.',
    capabilities: [
      'GPT-5.6 preview',
      'Low-latency positioning',
      'High-throughput positioning',
      'Function calling',
    ],
    scenarios: [
      'Batch classification',
      'Log summarization',
      'Agent subtasks',
      'Content triage',
    ],
    overview: [
      'GPT-5.6 Luna is the lightweight tier in the GPT-5.6 preview family represented in the current GPT88 catalog.',
      'It is positioned for frequent, shorter, latency-sensitive, and cost-sensitive tasks such as routing, preprocessing, summaries, classification, and intermediate agent steps.',
      'Luna should be evaluated as one layer in a model-routing strategy rather than assumed to replace stronger tiers on every complex task.',
    ],
    whenToUse: [
      'Use it for short-text classification, tagging, summaries, formatting, and lower-risk content generation',
      'Assign it bounded agent subtasks such as intent detection, tool selection, field extraction, or intermediate planning',
      'Evaluate it for interactive requests where low latency matters and the cost of an individual error is limited',
      'Pair it with Terra or Sol so difficult, long-context, or high-value tasks can be escalated',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to gpt-5.6-luna in OpenAI-compatible requests.',
      'Define explicit escalation rules so Luna handles bounded tasks while longer or more complex work moves to Terra or Sol.',
      'Load-test concurrency, timeout, and retry behavior before using it for batch automation.',
      'Call GET /v1/models or check the console to confirm that the current API key can access the model.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, and tool support are determined by the current GPT88 console configuration.',
      'GPT-5.6 Luna is a preview model. Its behavior and supported parameters may change, so validate it through a staged rollout with an escalation path.',
      'Do not use a lightweight tier as the only model for complex research, important code changes, or high-risk decisions.',
      'If quality is inconsistent, first check prompt length and task scope, then compare the same request with Terra or Sol.',
    ],
  },
  'claude-fable-5': {
    tagline:
      'Mythos-class Claude entry in the current GPT88 catalog for long-running agents, software work, and complex knowledge tasks.',
    capabilities: [
      'Mythos-class positioning',
      'Long-running agents',
      'Tool use',
      'Visual understanding',
    ],
    scenarios: [
      'Long-running coding agents',
      'Complex knowledge work',
      'Multi-step reasoning',
      'Research and analysis',
    ],
    overview: [
      'Claude Fable 5 is represented in the current GPT88 catalog as a high-capability Claude model for longer and more complex work.',
      'The catalog positioning emphasizes software engineering, knowledge work, visual tasks, and agent workflows that must continue across multiple files, tools, or stages.',
      'Treat this page as an integration guide for the current GPT88 route, not as a promise of account access, fixed performance, or a fixed commercial tier.',
    ],
    whenToUse: [
      'Evaluate it when a model must keep advancing across multiple turns, files, tools, or workflow stages',
      'Use representative migrations, refactors, test repairs, and long-running coding tasks during evaluation',
      'Test it on workflows that combine long documents, structured data, images, and multi-stage context',
      'Compare it with an existing Claude Opus route before selecting a new default for complex Claude workloads',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to claude-fable-5 in OpenAI-compatible requests.',
      'Claude- or Anthropic-style tools should also use the GPT88 Base URL and send the model ID in the format required by that client.',
      'Call GET /v1/models or check the console before switching a default, because model access can differ by API key and route.',
      'Run the same difficult workload against Claude Fable 5 and the current Claude Opus model before expanding traffic.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, permissions, and feature support are determined by the current GPT88 console configuration.',
      'The current catalog notes stricter safeguards for some high-risk requests; refusals or conservative handling should be included in acceptance testing.',
      'Do not infer a fixed price or guaranteed performance tier from the model name or this positioning summary.',
      'Use a staged rollout and keep a validated fallback route until production behavior is established on your own workload.',
    ],
  },
  'claude-fable-5-1': {
    tagline:
      'Claude Fable 5.1 is a featured Anthropic route for complex reasoning, long-running agents, software work, and knowledge tasks.',
    capabilities: ['Complex reasoning', 'Long-running agents', 'Code understanding', 'Tool use'],
    scenarios: ['Complex software tasks', 'Enterprise knowledge bases', 'Long documents', 'Multi-step automation'],
    overview: [
      'Claude Fable 5.1 is represented in the current GPT88 featured catalog as an iterative Claude Fable route for sustained, quality-first work.',
      'It is intended for workflows that need to preserve context, plan across several steps, use tools, and produce outputs with less rework. Confirm the actual features available to the current account before relying on them.',
      'If Claude Fable 5 is already in use, compare the same evaluation set on both versions before changing a production default.',
    ],
    whenToUse: [
      'Run multi-step agent workflows with planning, tools, and failure recovery',
      'Analyze large codebases, refactor across files, repair tests, and review changes',
      'Process long documents, structured material, and business rules in a single workflow',
      'Evaluate a new quality-first candidate within the Claude Fable family',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to claude-fable-5-1 in OpenAI-compatible requests.',
      'Claude- or Anthropic-style clients should use the same GPT88 Base URL and send the exact model ID in their native request format.',
      'Call GET /v1/models, then send a minimal POST /v1/chat/completions request before adding tools, streaming, structured output, or long context.',
      'Compare it with Claude Fable 5 or Claude Opus on a fixed workload while recording completion rate, rework, latency, and usage.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, permissions, and feature support are determined by the current GPT88 console configuration.',
      'A new model revision may change behavior, latency, or parameter support. Introduce it through a monitored canary instead of replacing all traffic at once.',
      'High-risk requests may receive stricter safeguards or refusals; include refusal handling and human escalation in acceptance testing.',
      'Keep a validated Claude Fable 5 or Claude Opus fallback until the route is stable on production-like workloads.',
    ],
  },
  'claude-opus-5-5': {
    tagline:
      'Latest featured Anthropic Opus model for long-running agentic coding, complex reasoning, and knowledge work.',
    capabilities: [
      '1M-token context',
      '128k max output',
      'Adaptive thinking',
      'Tool use',
    ],
    scenarios: [
      'Long-running coding agents',
      'Large codebase migrations',
      'Complex knowledge work',
      'Multi-tool automation',
    ],
    overview: [
      'Claude Opus 5.5 was released on September 22, 2026 for long-running agentic coding and knowledge work.',
      'The Claude API model ID is claude-opus-5-5. The model is documented with a 1M-token context window and 128k maximum output, which suits sustained planning, tool use, and quality-first workflows.',
      'Adaptive thinking is always on. Use the effort parameter to control thinking depth; the documented default effort is medium.',
    ],
    whenToUse: [
      'Evaluate it for migrations, refactors, bug sweeps, test repair, and cross-file review in large codebases',
      'Use it for long-running agents that plan across multiple steps, call tools, and recover from intermediate failures',
      'Test it on long documents, structured material, and business rules that require several stages of work',
      'Choose it as the latest Opus candidate when output quality matters more than minimum latency',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to claude-opus-5-5 in OpenAI-compatible requests.',
      'Claude- or Anthropic-style tools should use the same GPT88 Base URL and send the exact model ID in their native request format.',
      'Call GET /v1/models, then send a minimal POST /v1/chat/completions request before adding tools, streaming, or long context.',
      'When migrating from Claude Opus 5, review the changes to thinking, tool_choice, computer use, and text returned between tool calls before enabling advanced controls.',
    ],
    caveats: [
      'Availability, pricing, context and output limits, rate limits, routes, permissions, and feature support are determined by the current GPT88 console configuration and GET /v1/models.',
      'This is a newly released route. Canary it on a fixed evaluation set and representative workloads before changing a production default.',
      'Adaptive thinking is always on; native Claude Messages API integrations should use effort instead of legacy thinking disabled/enabled settings.',
      'Keep a tested Claude Fable 5.1, Claude Opus 4.8, or other stable fallback until quality, latency, usage, and tool behavior are established.',
    ],
  },
  'claude-opus-4-8': {
    tagline:
      'High-capability Opus model for long-running coding agents, complex reasoning, and professional knowledge work.',
    capabilities: [
      'Long-context workflows',
      'Large-output workflows',
      'Adaptive thinking',
      'Tool use',
    ],
    scenarios: [
      'Long-running coding agents',
      'Large codebase changes',
      'Complex document analysis',
      'Professional knowledge work',
    ],
    overview: [
      'Claude Opus 4.8 is represented in the current GPT88 catalog as a high-capability Opus model for agentic coding, complex reasoning, professional knowledge work, and reliable tool use.',
      'The source material behind the current catalog describes platform-dependent long-context support and large outputs. Confirm the context and output limits available to your GPT88 account before designing around them.',
      'It is best evaluated on sustained, multi-stage work where fewer corrections and stronger self-checking can matter more than minimum response time.',
    ],
    whenToUse: [
      'Evaluate it for migrations, refactors, bug sweeps, test repair, and cross-file review in large codebases',
      'Use it for long-running agent workflows that coordinate multiple tools and recover from intermediate failures',
      'Test it on long financial, legal, research, and structured materials that span multiple stages',
      'Choose it for professional outputs where consistency, structure, and reduced rework are important',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to claude-opus-4-8 in OpenAI-compatible requests.',
      'Claude- or Anthropic-style tools should use the same GPT88 Base URL and their native request format.',
      'The current catalog describes adaptive thinking and a high default effort; verify how the selected client and route expose those controls before relying on them.',
      'Start with a minimal request, then add tools, long context, caching, or advanced thinking controls separately so failures remain diagnosable.',
    ],
    caveats: [
      'Availability, pricing, context and output limits, rate limits, routes, permissions, and feature support are determined by the current GPT88 console configuration.',
      'If Claude Opus 4.7 is already stable in production, canary Claude Opus 4.8 on representative tasks before widening traffic.',
      'The current catalog notes parameter restrictions and adaptive-thinking differences in native Messages API flows; omit unsupported sampling controls and verify the route-specific request format.',
      'Keep a tested fallback until quality, latency, usage, and tool behavior are established in production-like conditions.',
    ],
  },
  'claude-opus-4-7': {
    tagline:
      'Quality-first Claude model for complex reasoning, long documents, agent decisions, and careful code review.',
    capabilities: [
      'Long-context workflows',
      'Quality-first reasoning',
      'Function calling',
      'Visual understanding',
    ],
    scenarios: [
      'Complex agent decisions',
      'Long-document analysis',
      'Research synthesis',
      'Code review',
    ],
    overview: [
      'Claude Opus 4.7 is positioned in the current GPT88 catalog as a flagship Claude model for complex reasoning, long-document understanding, and difficult task decomposition.',
      'It is a quality-first candidate when complex inputs, logical completeness, and reduced rework matter more than receiving the fastest response.',
      'Model access and the exact limits of context, vision, tools, and sampling parameters must still be confirmed for the current GPT88 route.',
    ],
    whenToUse: [
      'Use it for long materials, long-running conversations, or multi-turn planning',
      'Evaluate it when output quality, logical completeness, and clear explanations are important',
      'Place it in agent or tool-use workflows that require difficult decisions',
      'Test it on quality-sensitive workflows that combine text and image inputs',
    ],
    integrationNotes: [
      'OpenAI-compatible tools can use https://api.gpt88.cc with model set to claude-opus-4-7.',
      'Claude- or Anthropic-style tools such as Claude Code should use the same GPT88 Base URL and the request format expected by that client.',
      'Call GET /v1/models and send a minimal request before adding long documents, images, or a large tool set.',
      'Use a fixed evaluation set when comparing Claude Opus 4.7 with Opus 4.8 or a lighter Claude model.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, permissions, vision, and tool support are determined by the current GPT88 console configuration.',
      'A flagship positioning does not guarantee the best latency or usage profile for every workload; compare a lighter model where throughput matters.',
      'Introduce model changes through a staged rollout and measure errors, tool-call reliability, quality, latency, and usage before expanding traffic.',
    ],
  },
  'claude-opus-4-6': {
    tagline:
      'Quality-focused Opus model for long documents, polished writing, reasoning, and enterprise agent workflows.',
    capabilities: [
      'Long-context workflows',
      'High-quality writing',
      'Function calling',
      'Visual understanding',
    ],
    scenarios: [
      'Long-document analysis',
      'Product and professional writing',
      'High-quality translation',
      'Agent decisions',
    ],
    overview: [
      'Claude Opus 4.6 is represented in the current GPT88 catalog as a strong reasoning model for stable quality and mature written output.',
      'Compared with lighter models, its positioning favors more complex work, especially long-document analysis, high-quality content, and enterprise agent workflows.',
      'The exact capabilities available through a route can vary, so validate the current account and model configuration before production use.',
    ],
    whenToUse: [
      'Use it for long-document interpretation, report summaries, and research synthesis',
      'Evaluate it for professional writing, rewriting, translation, and content organization',
      'Test it in enterprise knowledge assistants and complex process-oriented agents',
      'Use it for multi-step workflows that depend on function calling',
    ],
    integrationNotes: [
      'OpenAI-compatible tools can use https://api.gpt88.cc with model set to claude-opus-4-6.',
      'Claude- or Anthropic-style tools should use the same GPT88 Base URL and their expected native request format.',
      'Validate the API key and exact model ID with a minimal request before adding production prompts, tools, or long context.',
      'Keep model ID, API key, and route configuration separate so each environment can be changed independently.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, permissions, vision, and tool support are determined by the current GPT88 console configuration.',
      'If real-time response speed matters more than maximum quality, compare Sonnet or Haiku on the same workload.',
      'Use a staged rollout and measure quality, latency, errors, and usage before changing an established production default.',
    ],
  },
  'claude-sonnet-4-6': {
    tagline:
      'Balanced Claude model for responsive production assistants, SaaS integrations, and tool-enabled workflows.',
    capabilities: [
      'Responsive interactions',
      'Function calling',
      'Visual understanding',
      'Streaming responses',
    ],
    scenarios: [
      'General assistants',
      'Support and ticket analysis',
      'Content review',
      'Production SaaS',
    ],
    overview: [
      'Claude Sonnet 4.6 is positioned in the current GPT88 catalog as a balance between response speed and model quality for common production workloads.',
      'It is lighter than an Opus-tier model while retaining a general-purpose reasoning and tool-use profile suited to assistants, support workflows, and SaaS products.',
      'Use this positioning as a starting hypothesis and confirm actual route behavior with representative requests.',
    ],
    whenToUse: [
      'Use it for frequent conversations, support, and ticket-processing workflows',
      'Evaluate it when a SaaS product needs a practical balance of quality and responsiveness',
      'Test it for image understanding or tool use when an Opus-tier model may be unnecessary',
      'Start with it as a team default, then route more difficult or lighter tasks to a different tier',
    ],
    integrationNotes: [
      'OpenAI-compatible tools can use https://api.gpt88.cc with model set to claude-sonnet-4-6.',
      'Claude- or Anthropic-style tools such as Claude Code should use the same GPT88 Base URL and their native request format.',
      'Validate streaming and tool use with a minimal request and confirm the model is available to the current API key.',
      'Record task-level quality and latency before selecting Sonnet as a default route.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, permissions, vision, and tool support are determined by the current GPT88 console configuration.',
      'A balanced default is not ideal for every task; compare Opus for difficult long-context work and Haiku for bounded high-volume work.',
      'Use a staged rollout and retain a tested fallback until production behavior is established.',
    ],
  },
  'claude-haiku-5-5': {
    tagline:
      'Featured Anthropic Haiku model for low-latency, high-throughput, and bounded production workflows.',
    capabilities: [
      'Low-latency positioning',
      'High-throughput positioning',
      'Batch text processing',
      'Lightweight agent steps',
    ],
    scenarios: [
      'High-frequency chat',
      'Classification and extraction',
      'Support and ticket routing',
      'Lightweight agent subtasks',
    ],
    overview: [
      'Anthropic positions Claude Haiku 5.5 as its fastest, cheapest, and most capable small model, and says it costs about 75% less to run on average than Claude Haiku 4.5. This is provider positioning; validate actual behavior on a fixed workload.',
      'It is a practical candidate for frequent, bounded requests where response time and throughput matter. Use a stronger model for difficult long-context work, multi-step planning, or quality-sensitive final output.',
      'The public GPT88 model square has not synced Haiku 5.5 yet, so this page is backed by a local catalog patch. Confirm the exact API model ID, access, pricing, and route with the console and GET /v1/models.',
    ],
    whenToUse: [
      'Use it for high-frequency support, ticketing, classification, extraction, and review assistance',
      'Process rewriting, summarization, routing, and structured text in batches',
      'Assign retrieval, judgment, formatting, or other bounded steps to it inside an agent',
      'Compare speed, quality, errors, and actual usage with Haiku 4.5 and your current default',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL and set model to claude-haiku-5-5 in an OpenAI-compatible request after confirming access for the current API key.',
      'Claude- or Anthropic-style tools should use the same GPT88 Base URL and the native request format required by that client.',
      'Validate non-streaming, streaming, structured output, and tools separately before adding batch or long-context workloads.',
      'Keep a tested Sonnet, Opus, or other lightweight fallback and record first-token latency, end-to-end latency, success rate, and usage.',
    ],
    caveats: [
      'The public announcement does not define GPT88 route pricing, context limits, rate limits, tools, or vision support; those fields are controlled by the current console configuration.',
      'Faster, cheaper, and more capable are release positioning claims, not guarantees for every prompt, concurrency level, or route. Test representative workloads.',
      'Canary a new model and keep a validated fallback until quality, latency, errors, and usage are established in production-like traffic.',
    ],
  },
  'gpt-5-5': {
    tagline:
      'Flagship-tier GPT model for general agents, structured outputs, tool calling, and multimodal application workflows.',
    capabilities: [
      'Function calling',
      'Visual understanding',
      'Structured output',
      'Long-context workflows',
    ],
    scenarios: [
      'General-purpose agents',
      'Production SaaS',
      'Multimodal assistants',
      'Complex workflows',
    ],
    overview: [
      'GPT-5.5 is positioned in the current GPT88 catalog as a flagship-tier OpenAI model for general-purpose applications, tools, and multimodal workflows.',
      'It is a practical candidate for teams already using OpenAI-compatible SDKs and looking for a low-friction way to evaluate a higher-capability default.',
      'The exact route, feature access, and operational limits remain specific to the current GPT88 console configuration.',
    ],
    whenToUse: [
      'Evaluate it for general-purpose agents, production SaaS, and complex workflows',
      'Use it for workloads that need structured output, JSON parsing, or function calling',
      'Test it on tasks that combine image understanding with text reasoning',
      'Choose it when the team already uses an OpenAI-compatible toolchain and wants minimal integration changes',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to gpt-5.5 in OpenAI-compatible requests.',
      'Start with a minimal /v1/chat/completions request, then add tools, structured output, streaming, or image inputs separately.',
      'Keep the model ID, API key, and route configuration separate so staging and production can change independently.',
      'Call GET /v1/models or check the console before rollout to confirm access for the current API key.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, permissions, vision, and tool support are determined by the current GPT88 console configuration.',
      'If latency or usage is more important than maximum capability, compare a lighter GPT tier on the same evaluation set.',
      'Use a staged rollout and measure output quality, errors, tool calls, latency, and usage before changing the production default.',
    ],
  },
  'gpt-5-4': {
    tagline:
      'Practical GPT model for general chat, SaaS integrations, streaming, structured output, and workflow automation.',
    capabilities: [
      'Function calling',
      'Structured output',
      'Streaming responses',
    ],
    scenarios: [
      'SaaS integrations',
      'General chat',
      'Workflow automation',
      'Support operations',
    ],
    overview: [
      'GPT-5.4 is positioned in the current GPT88 catalog as a practical OpenAI-compatible model for stable, cost-aware application workloads.',
      'It can serve as a starting candidate for general chat, ticket routing, and business automation while retaining tool-calling and structured-output workflows.',
      'Its role as a practical default should be validated against your own quality, latency, and usage requirements rather than inferred from the model name alone.',
    ],
    whenToUse: [
      'Use it for general chat, ticket routing, and business process automation',
      'Evaluate it when a SaaS team wants a straightforward OpenAI-compatible integration',
      'Test it for medium-complexity work that uses structured output, streaming, or function calling',
      'Use it as a default candidate while routing harder or lighter tasks to an appropriate tier',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc and set model to gpt-5.4 in OpenAI-compatible requests.',
      'Validate both streaming and non-streaming requests before enabling a complete workflow.',
      'Keep the model ID, API key, and route configuration separate so environments can be changed independently.',
      'Call GET /v1/models or check the console to confirm access for the current API key.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, permissions, and feature support are determined by the current GPT88 console configuration.',
      'More complex long-document or multimodal tasks may need a higher-capability model after workload-specific evaluation.',
      'Use a staged rollout and measure quality, errors, latency, and usage before adopting it as a production default.',
    ],
  },
  'kimi-k3': {
    tagline: 'Moonshot flagship model for long-horizon coding, knowledge work, and complex agent tasks.',
    capabilities: ['1M-token context', 'Long-horizon coding', 'Knowledge work', 'Native vision', 'Tool calling'],
    scenarios: ['Large codebase analysis', 'Long documents and research', 'Complex reasoning', 'Multi-step agents'],
    overview: [
      'Kimi K3 is a flagship model available through Moonshot’s Kimi API Platform. Its model ID is kimi-k3.',
      'Moonshot describes a 2.8T-parameter architecture with native visual understanding and a 1M-token context window, aimed at long-horizon coding, knowledge work, and reasoning.',
    ],
    whenToUse: [
      'Understanding large codebases and carrying out multi-step engineering work',
      'Processing long documents, research material, and structured knowledge tasks',
      'Evaluating visual inputs, tool calls, or agent workflows',
    ],
    integrationNotes: [
      'Use the GPT88 Base URL https://api.gpt88.cc, model ID kimi-k3, and endpoint /v1/chat/completions.',
      'Kimi K3 works with OpenAI-compatible SDKs, cURL, and agent tools. Call GET /v1/models first to confirm access for the current API key.',
      'Moonshot’s direct API documentation uses https://api.moonshot.ai/v1. GPT88 integrations should use the unified Base URL published by GPT88.',
    ],
    caveats: [
      'Model availability, routes, pricing, rate limits, and permissions are determined by the current GPT88 console configuration.',
      'A 1M-token context window does not mean every request should send the full context. Split work by task, reuse cached context, and monitor latency and cost.',
      'Validate the model on representative codebases, long documents, and tool-calling workloads before a production rollout.',
    ],
  },
  'kimi-k3-1-pro': {
    tagline: 'Moonshot Kimi K3.1 Pro for long-horizon coding, 3D creation, financial research, and agent workflows.',
    capabilities: ['1M-token context', 'Long-horizon coding', '3D modeling', 'Financial research', 'Vision'],
    scenarios: ['Complex coding and terminal tasks', '3D/CAD modeling', 'Financial document analysis', 'Long-horizon agents'],
    overview: [
      'Moonshot launched Kimi K3.1 Pro on October 23, 2026 as the first model in its K3.1 series. Moonshot describes it as a 3T-class model with a 1M-token context window and improvements in coding, 3D creation, finance, and agentic work.',
      'The Moonshot API model ID is kimi-k3.1-pro; the Highspeed variant is kimi-k3.1-pro-highspeed. Check the GPT88 console and GET /v1/models for current account availability and routing.',
      'Moonshot-reported benchmarks and Artificial Analysis evaluations both indicate stronger agentic performance, but use different harnesses, datasets, and evaluation conditions.',
    ],
    whenToUse: [
      'Multi-step engineering tasks in a terminal harness',
      'Generating or iterating on 3D/CAD assets from images or text',
      'Retrieval and analysis across long financial documents',
      'Long-context and tool-using agent evaluations with verifiable outcomes',
    ],
    integrationNotes: [
      'Use https://api.gpt88.cc for GPT88 and check GET /v1/models for kimi-k3.1-pro before making a minimal request through a supported compatible endpoint.',
      'Moonshot API IDs are kimi-k3.1-pro and kimi-k3.1-pro-highspeed. IDs can differ across products and third-party gateways.',
      'Kimi Code documentation says K3.1 Pro requires thinking mode. Confirm reasoning parameter support in the current client and gateway.',
    ],
    caveats: [
      'Most launch scores are vendor-reported. Comparisons may combine different harnesses and leaderboard sources; read each benchmark footnote.',
      'Artificial Analysis gave it 55 on its Intelligence Index and ranked it fourth at publication. This is one organization’s composite metric, not a universal task ranking.',
      'A 1M context limit does not guarantee latency, quota, or task cost. Measure actual tokens, cache use, retries, and success rate.',
      'GPT88 routes, pricing, limits, permissions, and features follow the current console and API key; Moonshot list prices do not establish GPT88 billing.',
    ],
  },
  'glm-5-3-flash': {
    tagline: 'Z.ai GLM-5.3-Flash for multimodal understanding, agentic coding, and efficient inference.',
    capabilities: ['Native multimodal', 'Long context', 'Coding and agents', 'Inference efficiency'],
    scenarios: ['Screenshot and image understanding', 'Coding agents', 'Long-running tool workflows', 'Frequent complex tasks'],
    overview: [
      'As of October 24, 2026, GLM-5.3-Flash is Z.ai’s newer public GLM-5 release, announced on August 26. It is the first natively multimodal model in the GLM-5 family. GLM-5.3 is the earlier flagship; Flash focuses on inference efficiency.',
      'Z.ai reports 320B total parameters, 18B active parameters, and up to 1M context. Release benchmarks and cost comparisons are vendor-reported, not a third-party controlled comparison or a guarantee for GPT88 routes.',
      'Official API and weight availability do not establish GPT88 availability. Check the GPT88 console and GET /v1/models for the current API key.',
    ],
    whenToUse: [
      'Process images or screenshots together with text instructions',
      'Generate code or run multi-step coding agents with tools',
      'Evaluate the tradeoff between throughput, long context, and capability',
      'Compare GLM routes on verifiable coding, visual, or office workflows',
    ],
    integrationNotes: [
      'The commonly documented model ID is glm-5.3-flash; confirm whether GPT88 uses this exact ID with GET /v1/models and the console.',
      'Start with a minimal text request via the GPT88 Base URL, then validate image input, reasoning parameters, tools, and streaming separately.',
      'Use fixed samples, permissions, and acceptance criteria to compare success, latency, usage, and rework against glm-5.3 or the current production model.',
    ],
    caveats: [
      'Newer release does not mean it replaces GLM-5.3 as the strongest flagship; Flash is an efficiency-focused variant.',
      'Z.ai Code Bench, Artificial Analysis Index, and cost claims use their respective test conditions and are reported by the source.',
      'A 1M context limit does not mean every GPT88 route enables 1M context or has the same cost, speed, and cache policy.',
      'GPT88 routes, price, limits, model IDs, image input, and tool support depend on the current console and API key.',
    ],
  },
}

const ENGLISH_DETAIL_ARRAY_FIELDS = [
  'capabilities',
  'scenarios',
  'overview',
  'whenToUse',
  'integrationNotes',
  'caveats',
] as const satisfies readonly (keyof LocalizedModelDetail)[]

for (const slug of indexableEnglishModels) {
  const detail = ENGLISH_MODEL_DETAILS[slug]
  const incomplete =
    !detail ||
    !detail.tagline.trim() ||
    ENGLISH_DETAIL_ARRAY_FIELDS.some(field => detail[field].length === 0)
  if (incomplete) {
    throw new Error(`Indexable English model detail is incomplete: ${slug}`)
  }
}

export function localizeModelEntry(model: ModelEntry, locale: Locale): ModelEntry {
  if (locale !== 'en') return model

  const detail = ENGLISH_MODEL_DETAILS[model.slug]
  const parentheticalProvider = model.provider.match(/\(([^()]*(?:[A-Za-z])[^()]*)\)\s*$/)?.[1]
  const providerWithoutHan = model.provider
    .replaceAll(/\p{Script=Han}/gu, '')
    .replace(/^[\s()（）-]+|[\s()（）-]+$/g, '')
  const provider = parentheticalProvider?.trim() || providerWithoutHan || 'Unknown provider'
  const category = model.category === 'chat'
    ? 'chat and reasoning'
    : model.category === 'image'
      ? 'image generation'
      : model.category === 'video'
        ? 'video generation'
        : 'audio'
  const localizedDetail: LocalizedModelDetail = detail || {
    tagline: `${provider} ${category} model available through the GPT88 unified API.`,
    capabilities: [],
    scenarios: [],
    overview: [
      `${model.name} is listed in the current GPT88 model catalog with model ID ${model.modelId}.`,
      'This route uses a generic English integration profile because a model-specific editorial profile has not been published. Confirm current access and behavior before production use.',
    ],
    whenToUse: [
      `Evaluate it when you need a ${category} model and want to keep an existing GPT88 integration.`,
      'Compare it with a model that already performs well on the same representative workload before changing a production default.',
    ],
    integrationNotes: [
      `Keep the exact model ID ${model.modelId} in the request body and use the endpoint displayed on this page.`,
      'Call GET /v1/models or check the GPT88 console first to confirm that the current API key can access the model.',
    ],
    caveats: [
      'Availability, pricing, context limits, rate limits, routes, permissions, and feature support are determined by the current GPT88 console configuration.',
      'Generic catalog copy is not a model capability guarantee. Validate output quality, errors, latency, and usage on your own workload.',
    ],
  }

  return {
    ...model,
    provider,
    ...localizedDetail,
    examples: model.examples.map(example => ({
      ...example,
      code: example.code.replaceAll('用一句话介绍 gpt88.cc', 'Introduce gpt88.cc in one sentence.'),
    })),
  }
}

/* ──────────────────────────────────────────────────────────────────
 * 元数据：分类与查询助手
 * ────────────────────────────────────────────────────────────────── */

export const CATEGORY_META: Record<
  ModelCategory,
  { title: string; subtitle: string }
> = {
  chat: {
    title: 'Chat',
    subtitle: '对话与推理 · /v1/chat/completions',
  },
  image: {
    title: 'Image',
    subtitle: '图像生成 · Gemini generateContent / images',
  },
  video: {
    title: 'Video',
    subtitle: '视频生成 · /v1/videos/generations',
  },
  audio: {
    title: 'Audio',
    subtitle: '语音识别与合成 · /v1/audio/*',
  },
}

export const CATEGORY_ORDER: ModelCategory[] = ['chat', 'image', 'video', 'audio']

/** 主推模型，按 FEATURED_SLUGS 顺序返回（仅返回真实存在于 catalog 的） */
export function getFeaturedModels(): ModelEntry[] {
  const bySlug = new Map(MODELS.map(m => [m.slug, m]))
  const result: ModelEntry[] = []
  for (const s of FEATURED_SLUGS) {
    const m = bySlug.get(s)
    if (m) result.push(m)
  }
  return result
}

/** 默认主推 slug：用作 LandingPage 默认进详情页的 slug */
export const DEFAULT_FEATURED_SLUG = FEATURED_SLUGS[0]

/** 按 slug 取模型，详情页路由用 */
export function findModel(slug: string): ModelEntry | undefined {
  return MODELS.find(m => m.slug === slug)
}

/**
 * 模型搜索：在 display_name / canonical_name / provider 推断结果 / descriptions_sample 中
 * 不区分大小写匹配子串。命中任一字段即视为命中。
 *
 * 不做加权排序——保留调用方传入的顺序（featured 在前 / 同分类按 vendors_count 等）。
 */
export function searchModels(models: ModelEntry[], q: string): ModelEntry[] {
  const query = q.trim().toLowerCase()
  if (!query) return models
  return models.filter(m => {
    const haystack = [
      m.name,
      m.modelId,
      m.provider,
      m.tagline,
      ...m.capabilities,
      ...m.scenarios,
      ...m.descriptionsSample,
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(query)
  })
}
