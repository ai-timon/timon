/** The picto of a permission sentence (`plugin-permissions.ts`): what it opens, at a glance. */
import {
  Activity, AudioLines, BadgeCheck, Bell, Blocks, BookOpen, Bot, Brain, ChartColumn, CircleHelp, ClipboardCheck, Clock,
  Cpu, Database, ExternalLink, FolderKanban, GitBranch, GitPullRequest, Globe, GraduationCap, HardDriveDownload, Image,
  KeyRound, KeySquare, LayoutDashboard, Link, ListOrdered, ListTodo, MessageSquare, MessagesSquare, Mic, PanelTop, Phone,
  PhoneCall, Play, Plug, Radio, Rocket, Send, Settings, ShieldCheck, SquareKanban, Target, UserCog, UserRound, Users,
  UsersRound, Volume2, Webhook, Workflow, Zap, FileSignature, AppWindow, Mail, MessageCircleQuestion,
  SquareSlash, type LucideIcon,
} from 'lucide-react';
import type { PermissionLine } from '@/lib/plugin-permissions';

export const PERMISSION_PICTOS: Readonly<Record<string, LucideIcon>> = {
  httpOutbound: Globe, httpPublic: ExternalLink, httpPublicImages: Image, hostExec: Play,
  voiceEngine: AudioLines, speechEngine: Volume2, callBubble: Phone, callSphere: PhoneCall,
  mcpIssue: KeySquare, mcpAttach: Plug, accountsActFor: UserCog, membershipSource: FolderKanban,
  missions: Bot, kanban: SquareKanban, todos: ListTodo, triggers: Zap, routines: Clock, kanbanPipelines: Workflow,
  approvals: ClipboardCheck, pipelines: Workflow, notify: Bell, storage: Database, settings: Settings, secrets: KeyRound,
  accounts: UserRound, plugins: Blocks, system: Activity, backup: HardDriveDownload, browser: AppWindow, docs: BookOpen,
  license: BadgeCheck, users: UsersRound, events: Radio, realtime: Radio, usage: ChartColumn, backends: Cpu,
  workflows: Workflow, transports: Send, contracts: FileSignature, connections: Link, webhooks: Webhook, agents: Users,
  messages: MessagesSquare, skills: GraduationCap, mcpServers: Plug, uiDocuments: PanelTop, questions: CircleHelp,
  notifications: Bell, memory: Brain, projects: FolderKanban, series: ListOrdered, worktrees: GitBranch,
  layout: LayoutDashboard, chat: MessageSquare, onboarding: Rocket, dictation: Mic, forge: GitPullRequest, google: Mail,
  dataSources: ChartColumn, missionGroups: Target, chatCommands: SquareSlash, models: MessageCircleQuestion,
};

/** A permission this client does not know keeps a neutral shield. */
export function permissionPicto(line: PermissionLine): LucideIcon {
  return PERMISSION_PICTOS[line.key?.split('.').pop() ?? ''] ?? ShieldCheck;
}
