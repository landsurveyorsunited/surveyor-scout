// The bare résumé page other websites embed in an iframe: ?embed=resume&profile=<username>[&t=<template>].
// It shows exactly what a signed-out visitor sees on the profile, nothing else from the app.
import React, { useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { profileShareLink } from '../../utils/scoutRoutes.ts';
import { ResumeDocument } from './ProfileResume.tsx';

export const EmbedResume: React.FC<{ username: string; template?: string | null }> = ({ username, template }) => {
  const [profile, setProfile] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    api<{ profile: any }>(`/api/profiles/${encodeURIComponent(username)}`)
      .then((r) => setProfile(r.profile))
      .catch((e) => setError(e?.message || 'Could not load this résumé.'));
  }, [username]);

  if (error) return <p style={{ font: '14px Inter, sans-serif', color: '#6b7280', padding: 16 }}>{error}</p>;
  if (!profile) return <p style={{ font: '14px Inter, sans-serif', color: '#6b7280', padding: 16 }} role="status">Loading…</p>;
  return (
    <div style={{ maxWidth: 816, margin: '0 auto' }}>
      <ResumeDocument profile={profile} template={template} showShare={false} />
      <p style={{ font: '12px Inter, sans-serif', textAlign: 'right', margin: '8px 4px' }}>
        <a href={profileShareLink(username)} target="_blank" rel="noopener" style={{ color: '#e8760a', fontWeight: 600 }}>View on Surveyor Scout</a>
      </p>
    </div>
  );
};
