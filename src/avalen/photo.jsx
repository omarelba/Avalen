// One image component for the app's photography (UX overhaul Phase 6): a tonal placeholder
// while it loads, an optional fixed aspect ratio, a fallback image if the first one fails,
// and a quiet tonal block (never a broken-image icon) if nothing loads.
import React, { useEffect, useState } from 'react';

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

export function Photo({ src, fallback, alt = '', ratio, className = '', style, eager = false, ...rest }) {
  const [stage, setStage] = useState(0); // 0: src, 1: fallback, 2: nothing loaded
  useEffect(() => setStage(0), [src, fallback]);
  const current = stage === 0 ? src || fallback : stage === 1 ? fallback : null;
  const shape = ratio ? { aspectRatio: String(ratio).replace(':', ' / '), ...style } : style;
  // Still an <img> (a clear pixel over the tonal background), so each screen's image styles apply.
  if (!current) {
    const { loading, onError, ...kept } = rest;
    return <img {...kept} className={`photo photo-missing ${className}`} style={shape} src={BLANK} alt={alt} data-photo-missing="" />;
  }
  return <img
    {...rest}
    className={`photo ${className}`}
    style={shape}
    src={current}
    alt={alt}
    loading={eager ? 'eager' : rest.loading || 'lazy'}
    fetchPriority={rest.fetchPriority || (eager ? 'high' : 'auto')}
    decoding="async"
    onError={(event) => { rest.onError?.(event); setStage(stage === 0 && fallback && fallback !== src ? 1 : 2); }}
  />;
}
