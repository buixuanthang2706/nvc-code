import React, { useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

const KEY = 'nvc_notice_dismissed_v1';

/** Dismissible one-line notice under the pair header. */
export const NoticeBar: React.FC = () => {
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const [hidden, setHidden] = useState(() => sessionStorage.getItem(KEY) === '1');
  if (hidden) return null;
  return (
    <div className="h-8 bg-[#181a20] border-b border-[#2b3139] px-4 flex items-center justify-between text-[11px] text-[#eaecef]">
      <div className="flex items-center gap-2 min-w-0">
        <Megaphone className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span className="truncate">
          {isVi
            ? 'NVC là sàn giả lập: giá thị trường lấy thật từ Binance, số dư và lệnh chỉ là demo, không dùng tiền thật.'
            : 'NVC is a simulator: live Binance market prices, demo balance and orders, no real money.'}
        </span>
      </div>
      <button
        onClick={() => {
          sessionStorage.setItem(KEY, '1');
          setHidden(true);
        }}
        className="text-[#848e9c] hover:text-white cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
