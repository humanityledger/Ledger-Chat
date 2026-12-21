'use client';

import { useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useT } from '@/lib/i18n/client';

export default function CommunityRedirectPage() {
  const t = useT();
  const router = useRouter();
  const params = useParams();

  useEffect(() => {
    const slug = params?.slug as string;
    if (slug) {
      router.replace(`/chat?join=${encodeURIComponent(slug)}`);
    } else {
      router.replace('/communities');
    }
  }, [params, router]);

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
      <p className="text-[13px] text-[#5d6574]" role="status">{t("Opening community…")}</p>
    </div>
  );
}
