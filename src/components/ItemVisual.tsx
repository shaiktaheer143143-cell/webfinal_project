import { useState } from 'react';
import {
  BookOpen,
  Briefcase,
  CreditCard,
  Droplets,
  KeyRound,
  Laptop,
} from 'lucide-react';

interface ItemVisualProps {
  imageUrl: string | null;
  title: string;
  category: string;
  type: 'lost' | 'found';
}

export function ItemVisual({ imageUrl, title, category, type }: ItemVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && !imgFailed) {
    return (
      <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
        <img
          src={imageUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  const renderCategoryIcon = () => {
    switch (category) {
      case 'Electronics':
        return <Laptop className="h-10 w-10 text-slate-700" strokeWidth={1.5} />;
      case 'ID Cards & Documents':
        return <CreditCard className="h-10 w-10 text-slate-700" strokeWidth={1.5} />;
      case 'Keys & Wallets':
        return <KeyRound className="h-10 w-10 text-slate-700" strokeWidth={1.5} />;
      case 'Books & Stationery':
        return <BookOpen className="h-10 w-10 text-slate-700" strokeWidth={1.5} />;
      case 'Bottles & Gear':
        return <Droplets className="h-10 w-10 text-slate-700" strokeWidth={1.5} />;
      default:
        return <Briefcase className="h-10 w-10 text-slate-700" strokeWidth={1.5} />;
    }
  };

  return (
    <div
      className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 flex flex-col items-center justify-center p-6 border-b border-slate-200/70"
      role="img"
      aria-label={`${category} illustration for ${title}`}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 h-full w-full opacity-35"
        viewBox="0 0 320 240"
        fill="none"
      >
        <path d="M0 60H320M0 120H320M0 180H320" stroke="#CBD5E1" strokeWidth="1" />
        <path d="M80 0V240M160 0V240M240 0V240" stroke="#CBD5E1" strokeWidth="1" />
        <circle
          cx="160"
          cy="112"
          r="54"
          stroke={type === 'found' ? '#059669' : '#DC2626'}
          strokeOpacity="0.22"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
      </svg>
      <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-xs">
        {renderCategoryIcon()}
      </div>
      <span className="relative z-10 mt-3 text-xs font-medium text-slate-500 text-center max-w-[85%] truncate">
        {category}
      </span>
    </div>
  );
}
