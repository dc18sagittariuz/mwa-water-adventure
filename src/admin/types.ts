/** รูปแบบสถิติที่ Apps Script ส่งกลับ (aggregate_ ใน docs/analytics/apps-script/Code.gs) */
export interface DailyRow { date: string; visitors: number; players: number; newPlayers: number; sessions: number; playMinutes: number }
export interface QuizRow { id: string; quest: string; text: string; players: number; firstTryWrong: number; firstTryWrongRate: number; wrongOptions: { option: string; text: string; players: number }[] }
export interface CertRow { org: string; certificates: number; lastAt: number }
export interface CommentRow { at: number; rating: number; comment: string; device: string }
export interface Stats {
  generatedAt: number;
  days: number;
  from: string;
  to: string;
  inactiveDays: number;
  totals: {
    visitors: number; newVisitors: number; players: number; newPlayers: number; returningPlayers: number;
    sessions: number; playSeconds: number; avgSessionSeconds: number; avgPlayerSeconds: number;
    completed: number; certificates: number; ratings: number; avgRating: number;
    onlineNow: number; playingNow: number; allTimePlayers: number; allTimeVisitors: number;
  };
  daily: DailyRow[];
  quests: {
    accepted: Record<string, number>; completed: Record<string, number>; dropped: Record<string, number>;
    medianMinutes: Record<string, number>; droppedBeforeFirst: number; inactivePlayers: number; neverAccepted: number;
  };
  steps: Record<string, number>;
  zones: Record<string, number>;
  devices: { desktop: number; phone: number; tablet: number };
  startHours: number[];
  heatmap: number[][];
  quiz: QuizRow[];
  certificates: CertRow[];
  rating: { distribution: number[]; comments: CommentRow[] };
}
