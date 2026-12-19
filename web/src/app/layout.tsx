import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CreatorFlow — 自媒体多 Agent 内容生产工厂',
  description: 'Glass-Box Multi-Agent DAG Content Factory with HITL & Time-Travel Replay',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
