import { Suspense } from 'react';
import { connection } from 'next/server';
import { getPortalCatalog } from '@/lib/drive';
import { PortalWorkspace } from '@/components/PortalWorkspace';

async function PortalLoader() {
  await connection();
  const catalog = await getPortalCatalog();
  return <PortalWorkspace initialCatalog={catalog} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="h-screen w-full flex items-center justify-center bg-white text-slate-500 text-sm">
          กำลังโหลดคลังบทเรียน...
        </div>
      }
    >
      <PortalLoader />
    </Suspense>
  );
}
