import React from 'react';
import { CloudRain, Activity, Clock, TrendingUp, Info } from 'lucide-react';
import './_group.css';

export function ActiveStock() {
  return (
    <div className="aria-container">
      <div className="aria-ambient-glow opacity-50"></div>

      {/* Top Bar */}
      <div className="flex justify-between items-start p-8 z-10 w-full shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#22d3ee] shadow-[0_0_8px_#22d3ee] animate-pulse"></div>
          <span className="text-xs uppercase tracking-[0.2em] text-[#22d3ee] font-medium">Aria Active</span>
        </div>
        
        <div className="flex flex-col items-end gap-1">
          <div className="text-2xl font-light text-[#e2e8f0]">3:58 PM</div>
          <div className="text-sm text-[#94a3b8] font-light">Oct 24</div>
          <div className="flex items-center gap-2 mt-2 px-3 py-1.5 rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(10,15,20,0.5)] backdrop-blur-md">
            <CloudRain className="w-4 h-4 text-[#22d3ee]" />
            <span className="text-xs text-[#e2e8f0]">San Francisco · 64° · Clear</span>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex px-12 pb-12 gap-16 z-10">
        
        {/* Left Column: Transcript & Avatar */}
        <div className="flex-1 flex flex-col justify-center">
          <div className="flex items-start gap-8 mb-12">
            <div className="aria-orb-active shrink-0">
              <div className="aria-orb-particles"></div>
              <div className="aria-orb-ring"></div>
              <div className="aria-orb-core"></div>
            </div>
            
            <div className="flex flex-col gap-6 pt-4">
              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-widest text-[#94a3b8]">You</span>
                <p className="text-2xl font-light text-[#e2e8f0]">"How's Apple doing?"</p>
              </div>
              
              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-widest text-[#22d3ee]">Aria</span>
                <p className="text-xl font-light leading-relaxed text-[#e2e8f0] opacity-90 max-w-2xl">
                  "Apple's at $201.34, up 1.2% on the day. That's roughly in line with the broader market — the S&P is up 0.9%. Worth noting this is the kind of move that's more market-wide than Apple-specific today."
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Contextual Card */}
        <div className="w-[480px] flex flex-col justify-center shrink-0">
          <div className="aria-glass-panel p-8 flex flex-col gap-6">
            
            {/* Header */}
            <div className="flex justify-between items-start">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <span className="text-2xl font-semibold tracking-tight text-[#e2e8f0]">AAPL</span>
                  <span className="px-2 py-0.5 rounded bg-[rgba(255,255,255,0.05)] text-xs text-[#94a3b8]">NASDAQ</span>
                </div>
                <div className="text-sm text-[#94a3b8]">Apple Inc.</div>
              </div>
              
              {/* Freshness Badge */}
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[rgba(34,211,238,0.1)] border border-[rgba(34,211,238,0.2)]">
                <div className="w-1.5 h-1.5 rounded-full bg-[#22d3ee] animate-pulse"></div>
                <span className="text-[10px] uppercase tracking-wider text-[#22d3ee]">Live · As of 3:58 PM ET</span>
              </div>
            </div>
            
            {/* Price Area */}
            <div>
              <div className="flex items-baseline gap-4 mb-2">
                <span className="text-5xl font-light text-[#e2e8f0]">$201.34</span>
                <span className="text-xl font-medium text-[#22d3ee] flex items-center gap-1">
                  <TrendingUp className="w-5 h-5" />
                  +$2.38 (1.20%)
                </span>
              </div>
            </div>
            
            {/* Sparkline Mock */}
            <div className="h-24 w-full py-2">
              <svg viewBox="0 0 100 30" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                <path d="M0,25 C10,25 15,20 20,22 C30,26 40,15 50,18 C60,21 70,5 80,10 C90,15 95,2 100,5" 
                      fill="none" stroke="rgba(34,211,238,0.8)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M0,25 C10,25 15,20 20,22 C30,26 40,15 50,18 C60,21 70,5 80,10 C90,15 95,2 100,5 L100,30 L0,30 Z" 
                      fill="url(#sparkline-gradient)" stroke="none"/>
                <defs>
                  <linearGradient id="sparkline-gradient" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="rgba(34,211,238,0.2)"/>
                    <stop offset="100%" stopColor="rgba(34,211,238,0)"/>
                  </linearGradient>
                </defs>
              </svg>
            </div>
            
            {/* Metrics */}
            <div className="grid grid-cols-2 gap-4 py-4 border-y border-[rgba(255,255,255,0.05)]">
              <div>
                <div className="text-xs text-[#94a3b8] mb-1 uppercase tracking-wider">Day Range</div>
                <div className="text-sm text-[#e2e8f0]">$198.50 – $201.88</div>
              </div>
              <div>
                <div className="text-xs text-[#94a3b8] mb-1 uppercase tracking-wider">Prev Close</div>
                <div className="text-sm text-[#e2e8f0]">$198.96</div>
              </div>
            </div>
            
            {/* Market Context */}
            <div className="flex flex-col gap-2">
              <div className="text-xs uppercase tracking-wider text-[#94a3b8] flex items-center gap-1">
                <Activity className="w-3 h-3" /> Market Context
              </div>
              <div className="text-sm text-[#e2e8f0] flex items-center gap-4">
                <span>S&P 500 <span className="text-[#22d3ee]">+0.9%</span></span>
                <span className="text-[#94a3b8]">·</span>
                <span>Nasdaq <span className="text-[#22d3ee]">+1.1%</span></span>
              </div>
            </div>
            
            {/* Footnote */}
            <div className="mt-2 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#94a3b8] opacity-60">
              <Info className="w-3 h-3" />
              Not financial advice
            </div>
            
          </div>
        </div>
      </div>
    </div>
  );
}