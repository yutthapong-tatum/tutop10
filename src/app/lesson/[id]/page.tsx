import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { getPortalCatalog } from '@/lib/drive';
import { LessonStandaloneClient } from '@/components/LessonStandaloneClient';

async function LessonLoader({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const catalog = await getPortalCatalog();
  const lesson = catalog.lessons.find((l) => l.id === id);

  if (!lesson) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-3 bg-slate-50 text-slate-900">
        <h1 className="text-lg font-bold">ไม่พบบทเรียนนี้</h1>
        <p className="text-sm text-slate-500">ไฟล์อาจถูกย้ายหรือลบออกจาก Google Drive แล้ว</p>
        <Link
          href="/"
          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
        >
          กลับไปหน้าหลัก
        </Link>
      </div>
    );
  }

  return <LessonStandaloneClient lesson={lesson} />;
}

export default function LessonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-screen w-full flex items-center justify-center bg-white text-slate-500 text-sm">
          กำลังเปิดบทเรียน...
        </div>
      }
    >
      <LessonLoader params={params} />
    </Suspense>
  );
}
