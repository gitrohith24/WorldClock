import React from 'react';

interface PagePlaceholderProps {
  number: string;
  title: string;
  description: string;
  nextStep: string;
}

export const PagePlaceholder: React.FC<PagePlaceholderProps> = ({
  number,
  title,
  description,
  nextStep,
}) => {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center">
      <span className="inline-block rounded-full bg-indigo-500/15 px-3 py-1 font-mono text-xs font-semibold text-indigo-300 border border-indigo-500/30">
        PAGE {number}
      </span>
      <h1 className="mt-3 text-2xl font-bold text-white">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {description}
      </p>
      <div className="mt-6 inline-block rounded-xl bg-slate-950 px-4 py-2 font-mono text-xs text-slate-300 border border-slate-800">
        Scheduled in {nextStep}
      </div>
    </div>
  );
};