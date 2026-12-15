import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, normalizeLanguageCode } from '../i18n/config';
import type { SupportedLanguage } from '../types/craftmitra';

interface LanguageSelectorProps {
  currentLanguage?: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
  compact?: boolean;
  fullWidth?: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  currentLanguage,
  onSelectLanguage,
  compact = false,
  fullWidth = false,
}) => {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeCode: SupportedLanguage =
    currentLanguage ?? normalizeLanguageCode(i18n.resolvedLanguage || i18n.language) ?? 'en';
  const activeOption =
    SUPPORTED_LANGUAGES.find((item) => item.code === activeCode) ?? SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <div ref={containerRef} className={`relative ${fullWidth ? 'w-full' : ''}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('common.selectLanguage')}
        title={t('common.selectLanguage')}
        className={`inline-flex items-center justify-between gap-1.5 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-2.5 py-2 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8] ${
          fullWidth ? 'w-full' : 'shrink-0'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 shrink-0 text-[#8B5E3C]" />
          <span>
            {compact
              ? activeOption.shortCode
              : activeOption.code === 'en'
                ? activeOption.nativeLabel
                : `${activeOption.nativeLabel} (${activeOption.englishLabel})`}
          </span>
        </span>
        <ChevronDown className="h-3 w-3 shrink-0 text-[#6C5E52]" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('common.selectLanguage')}
          className={`z-50 mt-1.5 rounded-xl border border-[#DFD3BF] bg-white p-1.5 shadow-xl ${
            fullWidth ? 'w-full' : 'absolute right-0 w-52'
          }`}
        >
          {SUPPORTED_LANGUAGES.map((lang) => {
            const selected = lang.code === activeCode;
            return (
              <button
                key={lang.code}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onSelectLanguage(lang.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                  selected
                    ? 'bg-[#F7F2E8] font-semibold text-[#8B5E3C]'
                    : 'font-medium text-[#3E342B] hover:bg-[#F7F2E8]'
                }`}
              >
                <span className="flex flex-col">
                  <span>{lang.nativeLabel}</span>
                  {lang.code !== 'en' && (
                    <span className="text-[10px] font-normal text-[#6C5E52]">
                      {lang.englishLabel}
                    </span>
                  )}
                </span>
                {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#8B5E3C]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
