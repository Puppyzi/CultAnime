'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { dubLanguages, languageName } from '../lib/languages';
import { CaptionsIcon, MicIcon } from './Icons';
import styles from './Languages.module.css';

export function languageList(codes) {
  return codes.map(languageName).join(', ');
}

const list = new Intl.ListFormat('en');

function tooltipLanguages(codes) {
  // Use the US label for unqualified English in the tooltip only.
  const names = codes.map((code) => languageName(code === 'en' ? 'en-US' : code));
  return list.format(new Set(names));
}

function availability(audio, subtitles) {
  const tracks = [];
  if (audio.length) tracks.push(`in ${tooltipLanguages(audio)} ${audio.length === 1 ? 'dub' : 'dubs'}`);
  if (subtitles.length) tracks.push(`with ${tooltipLanguages(subtitles)} subtitles`);
  return `Available ${tracks.join(' and ')}.`;
}

export default function Languages({ languages, summary = false, large = false }) {
  const id = useId();
  const ref = useRef(null);
  const [position, setPosition] = useState(null);
  const audio = dubLanguages(languages);
  const subtitles = languages?.subtitles || [];
  if (!audio.length && !subtitles.length) return null;

  const text = availability(audio, subtitles) + (summary ? ' Availability varies by episode.' : '');

  // Render outside horizontally scrolling shelves so the tooltip isn't clipped.
  function show() {
    const { left, width, top, bottom } = ref.current.getBoundingClientRect();
    const above = window.innerHeight - bottom < 150 && top > 170;
    const center = left + width / 2;
    const tipWidth = Math.min(large ? 296 : 288, window.innerWidth - 24);
    const gap = large ? 10 : 6;
    const margin = tipWidth / 2 + 12;
    const x = Math.min(Math.max(center, margin), window.innerWidth - margin);
    setPosition({
      width: tipWidth,
      left: x,
      '--tip-x': center - x + 'px',
      ...(above ? { bottom: window.innerHeight - top + gap } : { top: bottom + gap }),
    });
  }
  function hide() {
    setPosition(null);
  }
  function badge(codes, icon) {
    const code = codes.find((c) => c.startsWith('en')) || codes[0];
    return (
      code && (
        <span>
          {code.split('-')[0].toUpperCase()} {icon}
        </span>
      )
    );
  }

  return (
    <>
      <button
        ref={ref}
        type="button"
        className={styles.badges}
        data-languages=""
        aria-label={text}
        aria-describedby={position ? id : undefined}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') show();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') hide();
        }}
        onFocus={show}
        onBlur={hide}
        onClick={show}
        onKeyDown={(event) => {
          if (event.key === 'Escape') hide();
        }}
      >
        {badge(audio, <MicIcon />)}
        {badge(subtitles, <CaptionsIcon />)}
      </button>
      {position &&
        createPortal(
          <Tooltip id={id} position={position} onClose={setPosition} large={large}>
            {text}
          </Tooltip>,
          document.body
        )}
    </>
  );
}

function Tooltip({ id, position, onClose, children, large }) {
  useEffect(() => {
    const hide = () => onClose(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [onClose]);
  return (
    <div
      role="tooltip"
      id={id}
      className={styles.tooltip}
      data-large={large}
      data-above={position.bottom != null}
      style={position}
    >
      {children}
    </div>
  );
}
