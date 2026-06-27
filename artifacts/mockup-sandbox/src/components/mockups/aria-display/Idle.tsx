import React from 'react';
import { CloudRain, Mic } from 'lucide-react';
import './_group.css';

export function Idle() {
  return (
    <div className="aria-container">
      {/* Background ambient glow */}
      <div className="aria-ambient-glow"></div>

      {/* Top Bar */}
      <div className="flex justify-between items-start p-8 z-10 w-full">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#22d3ee] shadow-[0_0_8px_#22d3ee]"></div>
          <span className="text-xs uppercase tracking-[0.2em] text-[#94a3b8] font-medium">Aria System</span>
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

      {/* Center Avatar */}
      <div className="flex-1 flex flex-col items-center justify-center z-10 -mt-16">
        <div className="aria-orb-idle mb-12">
          <div className="aria-orb-particles"></div>
          <div className="aria-orb-ring"></div>
          <div className="aria-orb-core"></div>
        </div>
        
        <div className="flex flex-col items-center gap-4">
          <div className="text-[#e2e8f0] text-xl font-light tracking-wide opacity-80">
            Ready when you are...
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="h-16 border-t border-[rgba(255,255,255,0.05)] w-full flex items-center bg-[rgba(5,12,17,0.8)] backdrop-blur-md z-10 overflow-hidden">
        <div className="px-8 border-r border-[rgba(255,255,255,0.05)] h-full flex items-center flex-shrink-0">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-[#22d3ee]" />
            <span className="text-xs uppercase tracking-widest text-[#22d3ee]">Listening</span>
          </div>
        </div>
        <div className="aria-ticker-wrap flex-1 opacity-50">
          <div className="aria-ticker-content">
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">S&P 500</span> <span className="text-[#e2e8f0]">5,853.98</span> <span className="text-[#22d3ee]">+0.9%</span></span>
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">NASDAQ</span> <span className="text-[#e2e8f0]">18,573.13</span> <span className="text-[#22d3ee]">+1.1%</span></span>
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">BTC</span> <span className="text-[#e2e8f0]">$67,230.00</span> <span className="text-[#22d3ee]">+2.4%</span></span>
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">ETH</span> <span className="text-[#e2e8f0]">$2,654.12</span> <span className="text-[#22d3ee]">+1.8%</span></span>
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">10Y T-Note</span> <span className="text-[#e2e8f0]">4.24%</span> <span className="text-red-400">-0.02</span></span>
            {/* Duplicate for seamless looping */}
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">S&P 500</span> <span className="text-[#e2e8f0]">5,853.98</span> <span className="text-[#22d3ee]">+0.9%</span></span>
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">NASDAQ</span> <span className="text-[#e2e8f0]">18,573.13</span> <span className="text-[#22d3ee]">+1.1%</span></span>
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">BTC</span> <span className="text-[#e2e8f0]">$67,230.00</span> <span className="text-[#22d3ee]">+2.4%</span></span>
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">ETH</span> <span className="text-[#e2e8f0]">$2,654.12</span> <span className="text-[#22d3ee]">+1.8%</span></span>
            <span className="mx-6 text-sm font-light"><span className="text-[#94a3b8]">10Y T-Note</span> <span className="text-[#e2e8f0]">4.24%</span> <span className="text-red-400">-0.02</span></span>
          </div>
        </div>
      </div>
    </div>
  );
}