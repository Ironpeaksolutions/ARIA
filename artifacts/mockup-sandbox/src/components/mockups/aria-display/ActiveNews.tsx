import React from 'react';
import { CloudRain, Newspaper, ExternalLink, Clock } from 'lucide-react';
import './_group.css';

export function ActiveNews() {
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
                <p className="text-2xl font-light text-[#e2e8f0]">"What's happening in the news?"</p>
              </div>
              
              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase tracking-widest text-[#22d3ee]">Aria</span>
                <p className="text-xl font-light leading-relaxed text-[#e2e8f0] opacity-90 max-w-2xl">
                  "Here's a summary of the latest top stories. U.S. markets are showing broad gains today, led by the tech sector following solid earnings reports. Meanwhile, European regulators announced a new framework for AI oversight, and globally, central banks are signaling potential rate cuts by year-end."
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Contextual News Panel */}
        <div className="w-[500px] flex flex-col justify-center shrink-0">
          <div className="aria-glass-panel p-6 flex flex-col gap-4">
            
            {/* Header */}
            <div className="flex items-center gap-2 mb-2 px-2">
              <Newspaper className="w-4 h-4 text-[#22d3ee]" />
              <span className="text-sm uppercase tracking-widest text-[#94a3b8]">Top Stories</span>
            </div>
            
            {/* News Items */}
            <div className="flex flex-col gap-3">
              
              {/* Item 1 */}
              <a href="#" className="block p-4 rounded-xl border border-[rgba(255,255,255,0.03)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(34,211,238,0.05)] hover:border-[rgba(34,211,238,0.2)] transition-all group cursor-pointer">
                <div className="flex items-center gap-2 mb-2 text-[11px] uppercase tracking-wider text-[#94a3b8]">
                  <span className="text-[#e2e8f0]">Reuters</span>
                  <span>·</span>
                  <div className="flex items-center gap-1"><Clock className="w-3 h-3"/> 2h ago</div>
                </div>
                <h4 className="text-[15px] font-medium text-[#e2e8f0] leading-snug mb-1.5 group-hover:text-[#22d3ee] transition-colors">
                  Tech shares rally drives major indices to new daily highs
                </h4>
                <p className="text-sm text-[#94a3b8] font-light line-clamp-2 leading-relaxed">
                  Strong quarterly results from mega-cap tech firms lifted investor sentiment, sending the Nasdaq up over 1% in midday trading.
                </p>
              </a>

              {/* Item 2 */}
              <a href="#" className="block p-4 rounded-xl border border-[rgba(255,255,255,0.03)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(34,211,238,0.05)] hover:border-[rgba(34,211,238,0.2)] transition-all group cursor-pointer">
                <div className="flex items-center gap-2 mb-2 text-[11px] uppercase tracking-wider text-[#94a3b8]">
                  <span className="text-[#e2e8f0]">Bloomberg</span>
                  <span>·</span>
                  <div className="flex items-center gap-1"><Clock className="w-3 h-3"/> 4h ago</div>
                </div>
                <h4 className="text-[15px] font-medium text-[#e2e8f0] leading-snug mb-1.5 group-hover:text-[#22d3ee] transition-colors">
                  EU unveils comprehensive AI regulatory framework draft
                </h4>
                <p className="text-sm text-[#94a3b8] font-light line-clamp-2 leading-relaxed">
                  The proposed rules mandate strict transparency requirements for generative models while attempting to foster regional innovation.
                </p>
              </a>

              {/* Item 3 */}
              <a href="#" className="block p-4 rounded-xl border border-[rgba(255,255,255,0.03)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(34,211,238,0.05)] hover:border-[rgba(34,211,238,0.2)] transition-all group cursor-pointer">
                <div className="flex items-center gap-2 mb-2 text-[11px] uppercase tracking-wider text-[#94a3b8]">
                  <span className="text-[#e2e8f0]">Financial Times</span>
                  <span>·</span>
                  <div className="flex items-center gap-1"><Clock className="w-3 h-3"/> 5h ago</div>
                </div>
                <h4 className="text-[15px] font-medium text-[#e2e8f0] leading-snug mb-1.5 group-hover:text-[#22d3ee] transition-colors">
                  Central bank officials hint at synchronized rate easing
                </h4>
                <p className="text-sm text-[#94a3b8] font-light line-clamp-2 leading-relaxed">
                  Cooling inflation metrics have prompted discussions of potential rate cuts across multiple major economies before Q4.
                </p>
              </a>
              
            </div>
            
          </div>
        </div>
      </div>
    </div>
  );
}