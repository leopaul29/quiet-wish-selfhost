'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { LangToggle } from '@/components/LangToggle';
import { Chevron, Sheep } from '@/components/nengajo';
import { mockDb, lastApiError, getSavedGroups } from '@/lib/store';
import { useT } from '@/lib/i18n';

const FIELD = 'mt-1.5 mb-3 h-[50px] w-full border border-sumi bg-white px-3 text-[17px]';

export default function LandingPage() {
  const { t } = useT();
  const router = useRouter();
  const [creatorName, setCreatorName] = useState('');
  const [groupName, setGroupName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [failure, setFailure] = useState('');
  // localStorage does not exist during server rendering; the JSON string keeps the snapshot stable
  const savedJson = useSyncExternalStore(() => () => {}, () => JSON.stringify(getSavedGroups()), () => '[]');
  const savedGroups: ReturnType<typeof getSavedGroups> = useMemo(() => JSON.parse(savedJson), [savedJson]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!creatorName.trim() || !groupName.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setFailure('');

    const group = await mockDb.createGroup(groupName.trim(), creatorName.trim());

    if (group?.id && group?.token) {
      router.push(`/g/${group.id}#${group.token}`);
    } else {
      setFailure(t.createFailed(lastApiError || t.unknownError));
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div aria-hidden="true" className="absolute -top-[84px] -right-[76px] h-[300px] w-[300px] rounded-full bg-vermilion lg:-top-24 lg:-right-32 lg:h-[760px] lg:w-[760px]" />
      <Sheep onSun className="absolute top-[82px] right-6 w-[150px] lg:top-52 lg:right-36 lg:w-[400px]" />

      <main className="relative px-[22px] pt-5 pb-10 lg:px-[7vw] lg:pt-10">
        <div className="flex items-center justify-between">
          <p className="font-mincho text-[22px] font-extrabold">Quiet Wish</p>
          <LangToggle />
        </div>

        <div className="lg:max-w-md">
          <h1 className="mt-[168px] font-mincho text-[35px] font-extrabold leading-[1.12] lg:mt-20 lg:text-[52px]">
            {t.headline1}<br />{t.headline2}
          </h1>
          <p className="mt-3 leading-normal lg:text-lg">{t.subtitle}</p>

          <form onSubmit={handleCreate} className="mt-[18px]">
            <label htmlFor="creator-name" className="text-[15px] font-bold">{t.yourName}</label>
            <input id="creator-name" value={creatorName} onChange={e => setCreatorName(e.target.value)} maxLength={50} autoComplete="given-name" className={FIELD} />
            <label htmlFor="group-name" className="text-[15px] font-bold">{t.groupName}</label>
            <input id="group-name" value={groupName} onChange={e => setGroupName(e.target.value)} maxLength={80} autoComplete="off" className={FIELD} />
            <Button type="submit" className="mt-1 w-full" disabled={!creatorName.trim() || !groupName.trim() || isSubmitting}>
              {isSubmitting ? t.creating : t.start}
            </Button>
            {failure && <p role="alert" className="mt-3 font-bold text-vermilion">{failure}</p>}
          </form>
          <p className="mt-2.5 text-center text-sm">{t.noAccount}</p>

          {savedGroups.length > 0 && (
            <nav aria-label={t.yourGroups} className="mt-5">
              <p className="text-[15px] font-bold">{t.yourGroups}</p>
              <ul>
                {savedGroups.map(g => (
                  <li key={g.id}>
                    <a href={`/g/${g.id}#${g.token}`} className="flex min-h-12 items-center justify-between gap-3 border-b border-sumi text-[17px]">
                      <span className="truncate">{g.name}</span>
                      <Chevron />
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          <footer className="mt-5 flex flex-wrap gap-x-6 text-[15px] underline underline-offset-4">
            <Link href="/replay" className="inline-flex min-h-11 items-center">{t.openBackup}</Link>
          </footer>
        </div>
      </main>
    </div>
  );
}
