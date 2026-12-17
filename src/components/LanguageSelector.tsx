import React from 'react';
import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SupportedLanguage } from '../types/craftmitra';
import { LANGUAGE_METADATA, SUPPORTED_LANGUAGES } from '../utils/translationUtils';

interface LanguageSelectorProps {
  compact?: boolean;
  fullWidth?: boolean;
  currentLanguage: SupportedLanguage;
  onSelectLanguage: (lang: SupportedLanguage) => void;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  compact = false,
  fullWidth = false,
  currentLanguage,
  onSelectLanguage,
}) => {
  const { t } = useTranslation();

  return (
    <div
      className={`relative inline-flex items-center ${fullWidth ? 'w-full' : ''}`}
    >
      <Globe
        className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#8B5E3C]"
        aria-hidden="true"
      />
      <select
        aria-label={t('common.language')}
        value={currentLanguage}
        onChange={(e) => onSelectLanguage(e.target.value as SupportedLanguage)}
        className={`appearance-none rounded-lg border border-[#DFD3BF] bg-white py-2 pl-8 pr-6 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#F7F2E8] focus:border-[#8B5E3C] focus:outline-none ${
          fullWidth ? 'w-full' : compact ? 'max-w-[116px]' : 'min-w-[130px]'
        }`}
      >
        {SUPPORTED_LANGUAGES.map((code) => {
          const meta = LANGUAGE_METADATA[code];
          return (
            <option key={code} value={code}>
              {meta.nativeName}
            </option>
          );
        })}
      </select>
      <span
        className="pointer-events-none absolute right-2 text-[10px] text-[#6C5E52]"
        aria-hidden="true"
      >
        ▾
      </span>
    </div>
  );
};
