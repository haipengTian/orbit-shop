export interface DailyStatsItem { date: string; income: string; expense: string }
export const DashboardService = {
  async getDailyStats(days: number): Promise<DailyStatsItem[]> {
    return Array.from({ length: days }, (_, i) => {
      const date = new Date(); date.setDate(date.getDate() - days + i + 1);
      return { date: date.toISOString().slice(0, 10), income: String([320, 480, 260, 640, 520, 780, 420][i % 7]), expense: String([80, 160, 120, 90, 220, 140, 180][i % 7]) };
    });
  },
};
