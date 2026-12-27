"use client";
import React, { useMemo, useState } from 'react';
import { PriceChart } from './PriceChart';

declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
  }
}

interface Props {
  data: any;
  isLoading: boolean;
  langKey: string;
  t: any;
  onAnalyze?: (ticker: string, attachments?: any[], useAI?: boolean) => void;
  voiceLanguage?: string;
  user?: any;
  profile?: any;
  onUpgradePlan?: () => void;
}

const toFiniteNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const cleaned = value.replace(/,/g, '').trim();
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const StockScoreDisplay = ({ score, langKey }: { score: any; langKey: string }) => {
  if (!score || !score.scores) return null;

  const isChinese = langKey === 'Traditional Chinese' || langKey === 'Simplified Chinese';

  const categories = [
    { key: 'trend', label: isChinese ? '趨勢' : 'Trend', weight: 20 },
    { key: 'momentum', label: isChinese ? '動量' : 'Momentum', weight: 15 },
    { key: 'volume', label: 'Volume', weight: 15 },
    { key: 'valuation', label: isChinese ? '估值' : 'Valuation', weight: 15 },
    { key: 'fundamentals', label: isChinese ? '基本面' : 'Fundamentals', weight: 20 },
    { key: 'risk', label: isChinese ? '風險' : 'Risk', weight: 5 },
    { key: 'market', label: isChinese ? '市場/板塊' : 'Market/Sector', weight: 10 },
  ];

  const recText = String(score.recommendation || '');
  const getRecommendationColor = (rec: string) => {
    if (rec.includes('BUY')) return '#16A34A';
    if (rec.includes('HOLD')) return '#F59E0B';
    return '#DC2626';
  };

  const getRecommendationBg = (rec: string) => {
    if (rec.includes('BUY')) return '#DCFCE7';
    if (rec.includes('HOLD')) return '#FEF3C7';
    return '#FEE2E2';
  };

  const totalScoreNum = toFiniteNumber(score.totalScore);
  const recColor = getRecommendationColor(recText);

  return (
    <div
      style={{
        backgroundColor: 'white',
        borderRadius: '12px',
        padding: '20px',
        marginBottom: '16px',
        border: '1px solid #E5E7EB',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '20px' }}>📊</span>
            <h3 style={{ fontSize: '16px', fontWeight: 'bold', margin: 0 }}>
              {isChinese ? 'VibeAi 評分引擎' : 'VibeAi Score Engine'}
            </h3>
          </div>
          <div style={{ fontSize: '13px', color: '#6B7280', marginTop: '2px' }}>
            {isChinese ? '綜合評分' : 'Overall Score'}:
            <span style={{ fontWeight: 'bold', fontSize: '22px', color: '#2563EB', marginLeft: '6px' }}>
              {totalScoreNum !== null ? totalScoreNum.toFixed(1) : 'N/A'}
            </span>
            <span style={{ color: '#9CA3AF' }}>/100</span>
          </div>
        </div>
        <div
          style={{
            padding: '6px 16px',
            borderRadius: '20px',
            backgroundColor: getRecommendationBg(recText),
            color: recColor,
            fontWeight: 'bold',
            fontSize: '14px',
            border: `1px solid ${recColor}`,
          }}
        >
          {recText || 'HOLD'}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {categories.map(({ key, label, weight }) => {
          const catData = score.scores[key];
          const catScore = toFiniteNumber(catData?.score);
          if (!catData || catScore === null) return null;
          const percentage = Math.min(Math.max((catScore / weight) * 100, 0), 100);
          const barColor = percentage >= 80 ? '#22C55E' : percentage >= 60 ? '#F59E0B' : '#EF4444';

          return (
            <div key={key}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                <span>
                  {catData.emoji && <span style={{ marginRight: '4px' }}>{catData.emoji}</span>}
                  {label}
                  <span style={{ color: '#9CA3AF', fontSize: '11px', marginLeft: '4px' }}>({weight}%)</span>
                </span>
                <span style={{ fontWeight: 'bold' }}>
                  {catScore.toFixed(1)}/{weight}
                </span>
              </div>
              <div
                style={{
                  width: '100%',
                  height: '8px',
                  backgroundColor: '#F3F4F6',
                  borderRadius: '4px',
                  overflow: 'hidden',
                  marginTop: '2px',
                }}
              >
                <div
                  style={{
                    width: `${percentage}%`,
                    height: '100%',
                    backgroundColor: barColor,
                    borderRadius: '4px',
                    transition: 'width 0.5s ease',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          marginTop: '12px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 12px',
          backgroundColor: '#F8FAFC',
          borderRadius: '8px',
          fontSize: '12px',
        }}
      >
        <span style={{ color: '#6B7280' }}>{isChinese ? '⚠️ 風險評級' : '⚠️ Risk Rating'}:</span>
        <span
          style={{
            fontWeight: 'bold',
            color:
              score.riskLevel === 'Low' || score.riskLevel === 'Low-Moderate'
                ? '#16A34A'
                : score.riskLevel === 'Moderate'
                ? '#F59E0B'
                : '#EF4444',
          }}
        >
          {score.riskLevel || 'Moderate'}
        </span>
      </div>

      {score.explanation && (
        <div
          style={{
            marginTop: '12px',
            padding: '12px 14px',
            backgroundColor: '#F0F9FF',
            borderRadius: '8px',
            border: '1px solid #BAE6FD',
          }}
        >
          <p style={{ fontSize: '13px', color: '#1E293B', margin: 0, lineHeight: 1.5 }}>
            <strong>{isChinese ? '💡 分析摘要' : '💡 Analysis Summary'}:</strong>
            <br />
            {score.explanation}
          </p>
        </div>
      )}
    </div>
  );
};

const getRSISignalText = (rsiValue: unknown, langKey: string): string => {
  const rsi = toFiniteNumber(rsiValue);
  if (rsi === null) return '';

  const isChinese = langKey === 'Traditional Chinese' || langKey === 'Simplified Chinese';
  if (rsi < 30) {
    return isChinese
      ? `RSI(14) 為 ${rsi.toFixed(1)}，處於超賣區間。這通常被視為買入信號，顯示該股可能被低估，有望反彈。`
      : `RSI(14) at ${rsi.toFixed(1)} indicates oversold conditions. This is typically considered a BUY signal, suggesting the stock may be undervalued and due for a rebound.`;
  }
  if (rsi > 70) {
    return isChinese
      ? `RSI(14) 為 ${rsi.toFixed(1)}，處於超買區間。這通常被視為賣出信號，顯示該股可能被高估，有望回調。`
      : `RSI(14) at ${rsi.toFixed(1)} indicates overbought conditions. This is typically considered a SELL signal, suggesting the stock may be overvalued and due for a pullback.`;
  }
  return '';
};

const generateShareText = (data: any, langKey: string, customMessage: string = ''): string => {
  if (!data) return '';

  const isChinese = langKey === 'Traditional Chinese' || langKey === 'Simplified Chinese';
  const companyName = data.companyName || data.symbol || 'N/A';
  const symbol = data.symbol || 'N/A';
  const priceNum = toFiniteNumber(data.price);
  const changeNum = toFiniteNumber(data.changePercent) ?? 0;
  const rsiNum = toFiniteNumber(data.rsi);
  const recommendation =
    data.specificAnalysis?.specificRecommendation ||
    data.summary?.match(/建議[：:]\s*([^\n]+)/)?.[1]?.trim() ||
    'HOLD';
  const currency = data.currency || '$';
  const rsiSignal = getRSISignalText(rsiNum, langKey);

  const parts: string[] = [];
  if (customMessage.trim()) {
    parts.push(customMessage.trim(), '');
  }

  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  parts.push(
    isChinese
      ? `📊 今日關注股票 (${today})：${companyName} (${symbol})`
      : `📊 Stock of the Day (${today}): ${companyName} (${symbol})`
  );

  const priceStr = priceNum !== null ? priceNum.toFixed(2) : String(data.price ?? 'N/A');
  const changePrefix = changeNum > 0 ? '+' : '';
  parts.push(
    isChinese
      ? `💰 目前股價 ${currency}${priceStr} (${changePrefix}${changeNum.toFixed(2)}%)`
      : `💰 Current price ${currency}${priceStr} (${changePrefix}${changeNum.toFixed(2)}%)`
  );

  const rsiStr = rsiNum !== null ? rsiNum.toFixed(1) : String(data.rsi ?? 'N/A');
  parts.push(isChinese ? `📈 RSI(14) ${rsiStr}` : `📈 RSI(14) ${rsiStr}`);

  if (rsiSignal) parts.push(rsiSignal);

  parts.push(isChinese ? `💡 AI建議 ${recommendation}` : `💡 AI Recommendation ${recommendation}`);
  parts.push(
    '',
    isChinese
      ? '⚠️ 免責聲明：選股基於自主決策原則！'
      : '⚠️ Disclaimer: Stock selection is based on self-decision principle!',
    '',
    isChinese ? '⚡ 由 VibeAiLink 提供 AI 分析' : '⚡ Powered by VibeAiLink AI Analysis'
  );

  return parts.join('\n');
};

const ShareButtons = ({ data, langKey }: { data: any; langKey: string }) => {
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [shareMessage, setShareMessage] = useState('');

  const shareText = generateShareText(data, langKey, shareMessage);

  const getCleanUrl = () => {
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    url.searchParams.delete('error');
    url.searchParams.delete('error_code');
    url.searchParams.delete('error_description');
    return url.toString();
  };
  const shareUrl = getCleanUrl();

  const shareToFacebook = () => {
    const encodedUrl = encodeURIComponent(shareUrl);
    const encodedQuote = encodeURIComponent(shareText);
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedQuote}`,
      'facebook-share-dialog',
      'width=626,height=436,toolbar=0,menubar=0,scrollbars=yes'
    );
  };

  const shareToWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(`${shareText}\n\n${shareUrl}`)}`, '_blank');
  };

  const copyToClipboard = async () => {
    const textToCopy = `${shareText}\n\n${shareUrl}`;
    try {
      await navigator.clipboard?.writeText(textToCopy);
    } catch {
      // Fallback ignored in restricted webviews
    }
    alert(
      langKey === 'Traditional Chinese'
        ? '✅ 已複製到剪貼板！'
        : langKey === 'Simplified Chinese'
        ? '✅ 已复制到剪贴板！'
        : '✅ Copied to clipboard!'
    );
  };

  const downloadAsText = () => {
    const symbol = data?.symbol || 'stock';
    const text = `${shareText}\n\n${shareUrl}`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${symbol}-analysis-${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alert(
      langKey === 'Traditional Chinese'
        ? '✅ 文字已儲存！'
        : langKey === 'Simplified Chinese'
        ? '✅ 文字已保存！'
        : '✅ Text saved!'
    );
  };

  const shareButtons = [
    { icon: '📘', label: 'Facebook', onClick: shareToFacebook, color: '#1877F2' },
    { icon: '📱', label: 'WhatsApp', onClick: shareToWhatsApp, color: '#25D366' },
    {
      icon: '📋',
      label: langKey === 'Traditional Chinese' ? '複製' : langKey === 'Simplified Chinese' ? '复制' : 'Copy',
      onClick: copyToClipboard,
      color: '#6B7280',
    },
    {
      icon: '💾',
      label: langKey === 'Traditional Chinese' ? '儲存文字' : langKey === 'Simplified Chinese' ? '保存文字' : 'Save Text',
      onClick: downloadAsText,
      color: '#8B5CF6',
    },
  ];

  return (
    <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid #E5E7EB' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '8px',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <span style={{ fontSize: '11px', color: '#6B7280', display: 'flex', alignItems: 'center', gap: '4px' }}>
          📤 {langKey === 'Traditional Chinese' ? '分享分析報告' : langKey === 'Simplified Chinese' ? '分享分析报告' : 'Share Analysis'}
        </span>
        <button
          type="button"
          onClick={() => setShowShareMenu(!showShareMenu)}
          style={{
            fontSize: '10px',
            color: '#3B82F6',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          {showShareMenu ? '▼' : '▶'}{' '}
          {langKey === 'Traditional Chinese' ? '分享選項' : langKey === 'Simplified Chinese' ? '分享选项' : 'Share Options'}
        </button>
      </div>

      {showShareMenu && (
        <div>
          <div style={{ marginBottom: '12px' }}>
            <label style={{ fontSize: '10px', color: '#6B7280', display: 'block', marginBottom: '4px' }}>
              {langKey === 'Traditional Chinese'
                ? '添加您的評論 (可選)'
                : langKey === 'Simplified Chinese'
                ? '添加您的评论 (可选)'
                : 'Add your message (optional)'}
            </label>
            <textarea
              placeholder={
                langKey === 'Traditional Chinese'
                  ? '例如：本週是買入還是賣出時機？'
                  : langKey === 'Simplified Chinese'
                  ? '例如：本周是买入还是卖出时机？'
                  : 'E.g.: Time to BUY or Sell this week?'
              }
              value={shareMessage}
              onChange={(e) => setShareMessage(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1px solid #E5E7EB',
                fontSize: '11px',
                resize: 'vertical',
                minHeight: '50px',
                fontFamily: 'inherit',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {shareButtons.map((btn, idx) => (
              <button
                key={idx}
                type="button"
                onClick={btn.onClick}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  backgroundColor: btn.color,
                  color: 'white',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'opacity 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.opacity = '0.85';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.opacity = '1';
                }}
              >
                <span>{btn.icon}</span> {btn.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export const StockAnalysisModule: React.FC<Props> = ({ data, isLoading, langKey, user, profile, onUpgradePlan }) => {
  const [watchlistMessage, setWatchlistMessage] = useState<string | null>(null);

  const addToWatchlist = () => {
    const symbol = data?.symbol;
    if (!symbol) return;

    try {
      const saved = localStorage.getItem('stockWatchlist');
      const watchlist: string[] = saved ? JSON.parse(saved) : [];

      if (watchlist.includes(symbol)) {
        setWatchlistMessage(`⚠️ ${symbol} is already in your watchlist!`);
        setTimeout(() => setWatchlistMessage(null), 3000);
        return;
      }

      if (watchlist.length >= 10) {
        setWatchlistMessage('⚠️ Watchlist limit reached (max 10 stocks).');
        setTimeout(() => setWatchlistMessage(null), 3000);
        return;
      }

      watchlist.push(symbol);
      localStorage.setItem('stockWatchlist', JSON.stringify(watchlist));
      setWatchlistMessage(`✅ ${symbol} added to your watchlist!`);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('watchlistUpdated'));
      }
      setTimeout(() => setWatchlistMessage(null), 3000);
    } catch (error) {
      console.error('Error adding to watchlist:', error);
      setWatchlistMessage(`⚠️ Error adding ${symbol} to watchlist`);
      setTimeout(() => setWatchlistMessage(null), 3000);
    }
  };

  const creditsNum = toFiniteNumber(profile?.credits);
  if (user && creditsNum !== null && creditsNum <= 0 && !isLoading) {
    return (
      <div
        style={{
          textAlign: 'center',
          padding: '60px 20px',
          backgroundColor: 'white',
          borderRadius: '12px',
          margin: '20px',
        }}
      >
        <h3 style={{ color: '#DC2626', marginBottom: '16px' }}>
          {langKey === 'Traditional Chinese'
            ? '沒有足夠積分'
            : langKey === 'Simplified Chinese'
            ? '没有足够积分'
            : 'Insufficient Credits'}
        </h3>
        <p style={{ color: '#6B7280', marginBottom: '24px' }}>
          {langKey === 'Traditional Chinese'
            ? '您已經用完所有積分。請升級計劃以繼續使用。'
            : langKey === 'Simplified Chinese'
            ? '您已经用完所有积分。请升级计划以继续使用。'
            : 'You have used all your credits. Please upgrade your plan to continue.'}
        </p>
        <button
          type="button"
          onClick={onUpgradePlan}
          style={{
            backgroundColor: '#22C55E',
            color: 'white',
            border: 'none',
            padding: '10px 24px',
            borderRadius: '8px',
            cursor: 'pointer',
            fontWeight: 'bold',
          }}
        >
          {langKey === 'Traditional Chinese'
            ? '升級計劃'
            : langKey === 'Simplified Chinese'
            ? '升级计划'
            : 'Upgrade Plan'}
        </button>
      </div>
    );
  }

  const uiText =
    langKey === 'Traditional Chinese'
      ? {
          globalIndicesTitle: '全球市場指數',
          noData: '輸入股票代號開始分析',
          analyzing: '分析中...',
        }
      : langKey === 'Simplified Chinese'
      ? {
          globalIndicesTitle: '全球市场指数',
          noData: '输入股票代码开始分析',
          analyzing: '分析中...',
        }
      : {
          globalIndicesTitle: 'Global Market Indices',
          noData: 'Enter stock symbol to start analysis',
          analyzing: 'Analyzing...',
        };

  const globalIndices = [
    { name: 'S&P 500', value: '5,234.18', change: '+0.8%', positive: true },
    { name: 'NASDAQ', value: '16,428.82', change: '+1.2%', positive: true },
    { name: 'DAX', value: '18,456.32', change: '-0.3%', positive: false },
    { name: 'HSI', value: '19,234.56', change: '+0.5%', positive: true },
    { name: 'Nikkei 225', value: '38,234.12', change: '-0.7%', positive: false },
    { name: 'FTSE 100', value: '7,845.67', change: '+0.2%', positive: true },
  ];

  const chartData = useMemo(() => {
    const historical = data?.historical;
    if (!Array.isArray(historical) || historical.length === 0) return [];

    return historical.slice(-90).map((item: any) => ({
      date: item.date,
      price: item.close ?? item.price,
      close: item.close ?? item.price,
      upper: item.upper ?? null,
      middle: item.middle ?? null,
      lower: item.lower ?? null,
      volume: item.volume ?? 0,
      open: item.open ?? null,
      high: item.high ?? null,
      low: item.low ?? null,
    }));
  }, [data?.historical]);

  if (isLoading) {
    return (
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '20px', textAlign: 'center' }}>
        <div
          style={{
            width: '24px',
            height: '24px',
            border: '2px solid #3B82F6',
            borderTopColor: 'transparent',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
            margin: '0 auto 8px',
          }}
        />
        <p style={{ color: '#6B7280' }}>{uiText.analyzing}</p>
        <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (!data || !data.summary) {
    return (
      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '20px', textAlign: 'center' }}>
        <p style={{ color: '#9CA3AF' }}>{uiText.noData}</p>
        <p style={{ fontSize: '12px', color: '#9CA3AF', marginTop: '8px' }}>例如: 2330.TW, 0700.HK, TSLA</p>
      </div>
    );
  }

  const priceNum = toFiniteNumber(data.price);
  const changeNum = toFiniteNumber(data.changePercent);
  const rsiNum = toFiniteNumber(data.rsi);
  const isPositive = (changeNum ?? 0) > 0;

  const priceDisplay = priceNum !== null ? priceNum.toFixed(2) : 'N/A';
  const changeDisplay = changeNum !== null ? `${isPositive ? '+' : ''}${changeNum.toFixed(2)}%` : 'N/A';
  const rsiDisplay = rsiNum !== null ? rsiNum.toFixed(1) : 'N/A';

  const isChinese = langKey === 'Traditional Chinese' || langKey === 'Simplified Chinese';
  const translations: Record<string, string> = {
    Bullish: '看好',
    Bearish: '看淡',
    Neutral: '中性',
    Uptrend: '上升通道',
    Downtrend: '下降通道',
    Sideways: '區間震盪',
  };
  const macdDisplay = isChinese ? translations[data.macd] || data.macd || '中性' : data.macd || 'Neutral';
  const trendDisplay = isChinese ? translations[data.trend] || data.trend || '區間震盪' : data.trend || 'Sideways';

  const symbolStr = String(data.symbol || '');
  const currencySymbol = symbolStr.endsWith('.TW') ? 'NT$' : symbolStr.endsWith('.HK') ? 'HK$' : '$';
  const rsiSignal = getRSISignalText(rsiNum, langKey);

  return (
    <div style={{ maxWidth: '100%' }}>
      <div style={{ backgroundColor: '#FEF08A', borderRadius: '12px', padding: '12px', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
          <span style={{ fontSize: '14px' }}>🌍</span>
          <h3 style={{ fontSize: '12px', fontWeight: 'bold', color: '#B45309', margin: 0 }}>
            {uiText.globalIndicesTitle}
          </h3>
        </div>
        {[globalIndices.slice(0, 3), globalIndices.slice(3, 6)].map((row, rIdx) => (
          <div key={rIdx} style={{ display: 'flex', gap: '10px', marginBottom: rIdx === 0 ? '10px' : 0 }}>
            {row.map((idx, i) => (
              <div
                key={i}
                style={{ flex: 1, backgroundColor: 'white', borderRadius: '8px', padding: '8px', textAlign: 'center' }}
              >
                <p style={{ fontSize: '11px', fontWeight: 'bold', margin: '2px 0' }}>{idx.name}</p>
                <p style={{ fontSize: '14px', fontWeight: 'bold', margin: '4px 0' }}>{idx.value}</p>
                <p
                  style={{
                    fontSize: '11px',
                    fontWeight: 'bold',
                    color: idx.positive ? '#10B981' : '#EF4444',
                    margin: '2px 0',
                  }}
                >
                  {idx.change}
                </p>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div style={{ backgroundColor: '#FEF08A', borderRadius: '12px', padding: '12px', marginBottom: '16px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ backgroundColor: '#3B82F6', padding: '6px', borderRadius: '8px' }}>
              <span style={{ color: 'white', fontSize: '12px' }}>📊</span>
            </div>
            <div>
              <h3 style={{ fontSize: '14px', fontWeight: 'bold', margin: 0 }}>{data.symbol}</h3>
              {data.companyName && <p style={{ fontSize: '10px', color: '#6B7280', margin: 0 }}>{data.companyName}</p>}
            </div>
            <span style={{ fontSize: '13px', fontWeight: 'bold', color: isPositive ? '#10B981' : '#EF4444' }}>
              {changeDisplay}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontSize: '10px', color: '#6B7280', margin: 0 }}>{isChinese ? '股價' : 'Price'}</p>
              <p style={{ fontSize: '16px', fontWeight: 'bold', margin: 0 }}>
                {currencySymbol}
                {priceDisplay}
              </p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontSize: '10px', color: '#6B7280', margin: 0 }}>RSI(14)</p>
              <p style={{ fontSize: '16px', fontWeight: 'bold', color: '#3B82F6', margin: 0 }}>{rsiDisplay}</p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontSize: '10px', color: '#6B7280', margin: 0 }}>MACD</p>
              <p
                style={{
                  fontSize: '12px',
                  fontWeight: 'bold',
                  margin: 0,
                  color: data.macd === 'Bullish' ? '#10B981' : data.macd === 'Bearish' ? '#EF4444' : '#6B7280',
                }}
              >
                {macdDisplay}
              </p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontSize: '10px', color: '#6B7280', margin: 0 }}>{isChinese ? '趨勢' : 'Trend'}</p>
              <p style={{ fontSize: '14px', fontWeight: 'bold', margin: 0 }}>
                {data.trend === 'Uptrend' ? '📈' : data.trend === 'Downtrend' ? '📉' : '➡️'} {trendDisplay}
              </p>
            </div>
          </div>
        </div>
      </div>

      <PriceChart data={chartData} />

      <div style={{ backgroundColor: 'white', borderRadius: '12px', padding: '20px', border: '1px solid #E5E7EB' }}>
        {data?.symbol && user && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              marginBottom: '16px',
              paddingBottom: '12px',
              borderBottom: '1px solid #E5E7EB',
            }}
          >
            <button
              type="button"
              onClick={addToWatchlist}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 16px',
                backgroundColor: '#FEF3C7',
                color: '#D97706',
                border: '1px solid #FDE68A',
                borderRadius: '40px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: '500',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#FDE68A';
                e.currentTarget.style.transform = 'scale(1.02)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#FEF3C7';
                e.currentTarget.style.transform = 'scale(1)';
              }}
            >
              <span style={{ fontSize: '16px' }}>⭐</span>
              Add {data.symbol} to Watchlist
            </button>
          </div>
        )}

        {watchlistMessage && (
          <div
            style={{
              marginBottom: '16px',
              padding: '10px',
              borderRadius: '8px',
              backgroundColor: watchlistMessage.includes('✅') ? '#ECFDF5' : '#FEF2F2',
              color: watchlistMessage.includes('✅') ? '#10B981' : '#EF4444',
              fontSize: '12px',
              textAlign: 'center',
            }}
          >
            {watchlistMessage}
          </div>
        )}

        {rsiSignal && (
          <div
            style={{
              marginBottom: '16px',
              padding: '10px 14px',
              backgroundColor: '#ECFDF5',
              borderRadius: '8px',
              border: '1px solid #86EFAC',
              fontSize: '13px',
              color: '#065F46',
            }}
          >
            💡 {rsiSignal}
          </div>
        )}

        {data.stockScore && <StockScoreDisplay score={data.stockScore} langKey={langKey} />}

        <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, fontSize: '13px' }}>{data.summary}</div>

        <ShareButtons data={data} langKey={langKey} />

        <div style={{ borderTop: '1px solid #E5E7EB', marginTop: '16px', paddingTop: '12px', fontSize: '11px', color: '#9CA3AF' }}>
          <span>AI Analysis by vibeailink.com • {new Date().toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
};
