'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { BookmarkIcon, CloseIcon, MenuIcon, SearchIcon, SettingsIcon } from './Icons';
import { fetchJson } from '../lib/client-api';
import { CardPoster } from './AnimeCard';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [activeResult, setActiveResult] = useState(-1);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const navRef = useRef(null);
  const menuButtonRef = useRef(null);
  const firstNavLinkRef = useRef(null);
  const shouldFocusFirstNavLinkRef = useRef(false);
  const searchRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    function handlePointerDown(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
      if (navRef.current && !navRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    }

    function handleKeyDown(e) {
      if (
        e.key === '/' &&
        !e.defaultPrevented &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.target.isContentEditable &&
        !e.target.closest?.('input, textarea, select, [role="dialog"]') &&
        !document.fullscreenElement
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
      if (e.key === 'Escape') {
        const menuWasOpen = navRef.current?.querySelector('.navbar-links.is-open');
        setShowDropdown(false);
        setIsMenuOpen(false);
        if (menuWasOpen) menuButtonRef.current?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    setIsMenuOpen(false);
    setShowDropdown(false);
    setQuery('');
  }, [pathname]);

  useEffect(() => {
    if (isMenuOpen && shouldFocusFirstNavLinkRef.current) {
      firstNavLinkRef.current?.focus();
    }
    shouldFocusFirstNavLinkRef.current = false;
  }, [isMenuOpen]);

  useEffect(() => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setActiveResult(-1);
      setResults([]);
      setShowDropdown(false);
      setSearchLoading(false);
      setSearchError('');
      return;
    }

    const controller = new AbortController();
    setSearchLoading(true);
    setResults([]);
    setSearchError('');
    setActiveResult(-1);
    setShowDropdown(true);
    const timer = window.setTimeout(async () => {
      try {
        const data = await fetchJson(`/api/search?q=${encodeURIComponent(trimmedQuery)}`, {
          signal: controller.signal,
        });
        setResults(data.anime || []);
      } catch (error) {
        if (error.name !== 'AbortError') {
          setResults([]);
          setSearchError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function openResult(result) {
    if (!result) return;
    setShowDropdown(false);
    setQuery('');
    inputRef.current?.blur();
    router.push(`/anime/${result.id}`);
  }

  function handleSearchKeyDown(event) {
    if (event.nativeEvent.isComposing || !query.trim()) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (showDropdown && results[activeResult]) {
        openResult(results[activeResult]);
      } else {
        setShowDropdown(false);
        setQuery('');
        inputRef.current?.blur();
        router.push(`/browse?q=${encodeURIComponent(query.trim())}`);
      }
      return;
    }
    if (!showDropdown) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveResult((current) => Math.min(results.length - 1, current + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveResult((current) => Math.max(-1, current - 1));
    }
  }

  useEffect(() => {
    if (activeResult >= 0 && showDropdown) {
      searchRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeResult, showDropdown]);

  const navLinks = [
    { href: '/', label: 'Home' },
    { href: '/browse', label: 'Browse' },
    { href: '/airing', label: 'Airing' },
    { href: '/anime-index', label: 'Index', reload: true },
    { href: '/request', label: 'Request', reload: true },
    { href: '/watchlist', label: 'Watchlist', mobileOnly: true },
    { href: '/admin', label: 'Admin', mobileOnly: true },
  ];
  const inMyLists = pathname === '/watchlist' || pathname === '/history';
  const isActive = (link) => {
    if (link.href === '/watchlist') return inMyLists;
    if (link.href === '/anime-index') {
      return pathname === '/anime-index' || pathname === '/index';
    }
    return pathname === link.href;
  };

  return (
    <nav className="navbar" ref={navRef} aria-label="Primary navigation">
      <Link href="/" className="navbar-logo" aria-label="CultAnime">
        <Image src="/icon.svg" alt="" width={38} height={38} unoptimized />
        <span>cult</span>
        <span className="navbar-logo-anime">Anime</span>
      </Link>
      <div id="navbar-main-links" className={`navbar-links${isMenuOpen ? ' is-open' : ''}`}>
        {navLinks.map((l) =>
          l.reload ? (
            <a
              key={l.href}
              href={l.href}
              className={isActive(l) ? 'active' : ''}
              aria-current={isActive(l) ? 'page' : undefined}
              onClick={() => setIsMenuOpen(false)}
            >
              {l.label}
            </a>
          ) : (
            <Link
              key={l.href}
              ref={l.href === '/' ? firstNavLinkRef : undefined}
              href={l.href}
              className={`${l.mobileOnly ? 'navbar-mobile-link' : ''}${isActive(l) ? ' active' : ''}`}
              aria-current={isActive(l) ? 'page' : undefined}
              onClick={() => setIsMenuOpen(false)}
            >
              {l.label}
            </Link>
          )
        )}
      </div>
      <div
        className="navbar-search"
        ref={searchRef}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setShowDropdown(false);
        }}
      >
        <span className="search-icon">
          <SearchIcon />
        </span>
        <input
          ref={inputRef}
          aria-keyshortcuts="/"
          type="search"
          placeholder="Search anime..."
          aria-label="Search anime"
          role="combobox"
          aria-autocomplete="list"
          aria-controls={showDropdown ? 'navbar-search-results' : undefined}
          aria-expanded={showDropdown}
          aria-activedescendant={
            showDropdown && results[activeResult]
              ? `navbar-search-result-${results[activeResult].id}`
              : undefined
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          onFocus={() => {
            setIsMenuOpen(false);
            if (query.trim()) setShowDropdown(true);
          }}
        />
        {!query && <kbd aria-hidden="true">/</kbd>}
        {showDropdown && (
          <div
            id="navbar-search-results"
            className="search-dropdown"
            role="listbox"
            aria-label="Anime search results"
          >
            {searchLoading && <p className="search-dropdown-status">Searching…</p>}
            {!searchLoading && searchError && (
              <p className="search-dropdown-status search-dropdown-error">
                Search is unavailable. Try again.
              </p>
            )}
            {!searchLoading && !searchError && results.length === 0 && (
              <p className="search-dropdown-status">No anime found.</p>
            )}
            {results.map((a) => (
              <Link
                key={a.id}
                id={`navbar-search-result-${a.id}`}
                href={`/anime/${a.id}`}
                role="option"
                aria-selected={results[activeResult]?.id === a.id}
                className={`search-result${results[activeResult]?.id === a.id ? ' active' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setShowDropdown(false);
                  setQuery('');
                  inputRef.current?.blur();
                }}
              >
                <CardPoster anime={a} width={36} height={54} />
                <div className="search-result-info">
                  <h4>{a.title}</h4>
                  <p>
                    {[a.format === 'MOVIE' ? 'Movie' : a.episode_count && `${a.episode_count} EP`, a.year]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
      <div className="navbar-tools">
        <Link href="/watchlist" aria-current={inMyLists ? 'page' : undefined}>
          <BookmarkIcon /> Watchlist
        </Link>
        <Link
          href="/admin"
          aria-label="Admin"
          title="Admin"
          aria-current={pathname.startsWith('/admin') ? 'page' : undefined}
        >
          <SettingsIcon />
        </Link>
      </div>
      <button
        ref={menuButtonRef}
        className="navbar-menu-toggle"
        type="button"
        aria-controls="navbar-main-links"
        aria-expanded={isMenuOpen}
        aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        onClick={(event) => {
          setShowDropdown(false);
          const openedWithKeyboard = event.detail === 0;
          setIsMenuOpen((current) => {
            const next = !current;
            shouldFocusFirstNavLinkRef.current = next && openedWithKeyboard;
            return next;
          });
        }}
      >
        {isMenuOpen ? <CloseIcon /> : <MenuIcon />}
      </button>
    </nav>
  );
}
