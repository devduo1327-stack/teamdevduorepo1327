import React from 'react';
import { motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ButtonProps {
  children?: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline' | 'accent';
  className?: string;
  disabled?: boolean;
  icon?: any;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  loading?: boolean;
  playSound?: (url: string) => void;
  title?: string;
  type?: 'button' | 'submit' | 'reset';
  style?: React.CSSProperties;
}

export const Button: React.FC<ButtonProps> = ({ 
  children, 
  onClick, 
  variant = 'primary', 
  className = '', 
  disabled = false,
  icon: Icon,
  size = 'md',
  loading = false,
  playSound: playSoundFn,
  title,
  type = 'button',
  style
}) => {
  const variants = {
    primary: "bg-indigo-600 text-white shadow-[0_10px_20px_rgba(79,70,229,0.3)] hover:bg-indigo-700",
    secondary: "bg-slate-100 text-slate-600 hover:bg-slate-200",
    danger: "bg-rose-600 text-white shadow-[0_10px_20px_rgba(225,29,72,0.3)] hover:bg-rose-700",
    ghost: "bg-transparent text-slate-500 hover:bg-slate-100",
    outline: "bg-transparent border-2 border-slate-200 text-slate-600 hover:border-indigo-600 hover:text-indigo-600",
    accent: "bg-amber-500 text-white shadow-[0_10px_20px_rgba(245,158,11,0.3)] hover:bg-amber-600"
  };

  const sizes = {
    sm: "px-3 py-1.5 text-xs rounded-lg",
    md: "px-5 py-2.5 text-sm rounded-xl",
    lg: "px-8 py-4 text-base rounded-2xl",
    xl: "px-10 py-5 text-lg rounded-[2rem]"
  };

  const CLICK_SOUND = "https://cdn.pixabay.com/audio/2022/03/10/audio_f9c1692e8a.mp3";

  return (
    <motion.button
      type={type}
      style={style}
      whileHover={!disabled && !loading ? { scale: 1.02, y: -2 } : {}}
      whileTap={!disabled && !loading ? { scale: 0.98 } : {}}
      onClick={(e) => {
        if (!disabled && !loading) {
          if (playSoundFn) playSoundFn(CLICK_SOUND);
          onClick?.();
        }
      }}
      disabled={disabled || loading}
      title={title}
      className={cn(
        "relative flex items-center justify-center gap-2 font-black italic uppercase tracking-tight transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed overflow-hidden group",
        variants[variant],
        sizes[size],
        className
      )}
    >
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
      {loading ? (
        <Loader2 className="animate-spin" size={size === 'sm' ? 14 : 20} />
      ) : (
        <>
          {Icon && <Icon size={size === 'sm' ? 14 : 20} className="group-hover:rotate-12 transition-transform" />}
          {children}
        </>
      )}
    </motion.button>
  );
};
