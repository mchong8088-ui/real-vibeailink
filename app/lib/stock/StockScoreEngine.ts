export interface ScoreResult {
  category: string;
  score: number;
  maxScore: number;
  weight: number;
  emoji: '🟢' | '🟡' | '🔴';
  details: string[];
}

export interface StockScore {
  totalScore: number;
  recommendation: 'STRONG BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG SELL';
  riskLevel: 'Low' | 'Low-Moderate' | 'Moderate' | 'High' | 'Very High';
  scores: {
    trend: ScoreResult;
    momentum: ScoreResult;
    volume: ScoreResult;
    valuation: ScoreResult;
    fundamentals: ScoreResult;
    risk: ScoreResult;
    market: ScoreResult;
  };
  explanation: string;
  categoryBreakdown: Array<{
    category: string;
    score: number;
    maxScore: number;
    emoji: '🟢' | '🟡' | '🔴';
    details: string[];
  }>;
}

export class StockScoreEngine {
  private symbol: string;
  private stockData: any;
  private fundamentals: any;

  constructor(symbol: string, stockData: any, fundamentals: any) {
    this.symbol = symbol;
    this.stockData = stockData;
    this.fundamentals = fundamentals || {};
  }

  private getEmoji(score: number, max: number): '🟢' | '🟡' | '🔴' {
    const percentage = score / max;
    if (percentage >= 0.8) return '🟢';
    if (percentage >= 0.6) return '🟡';
    return '🔴';
  }

  private calculateTrendScore(): ScoreResult {
    const weight = 20;
    let score = 0;
    const details: string[] = [];
    
    const price = this.stockData.price;
    const sma20 = this.stockData.sma20;
    const sma50 = this.stockData.sma50;
    const trend = this.stockData.trend;

    // Price vs MA50 (7 points)
    if (price && sma50) {
      if (price > sma50 * 1.05) {
        score += 7;
        details.push('Price well above MA50 (+7)');
      } else if (price > sma50) {
        score += 5;
        details.push('Price above MA50 (+5)');
      } else if (price > sma50 * 0.95) {
        score += 2;
        details.push('Price near MA50 (+2)');
      } else {
        details.push('Price below MA50 (0)');
      }
    }

    // Price vs SMA20 (7 points)
    if (price && sma20) {
      if (price > sma20 * 1.05) {
        score += 7;
        details.push('Price well above SMA20 (+7)');
      } else if (price > sma20) {
        score += 5;
        details.push('Price above SMA20 (+5)');
      } else if (price > sma20 * 0.95) {
        score += 2;
        details.push('Price near SMA20 (+2)');
      } else {
        details.push('Price below SMA20 (0)');
      }
    }

    // Trend direction (6 points)
    if (trend === 'Uptrend') {
      score += 6;
      details.push('Strong uptrend (+6)');
    } else if (trend === 'Sideways') {
      score += 3;
      details.push('Sideways trend (+3)');
    } else {
      details.push('Downtrend (0)');
    }

    return {
      category: 'Trend',
      score: Math.min(score, weight),
      maxScore: weight,
      weight,
      emoji: this.getEmoji(score, weight),
      details
    };
  }

  private calculateMomentumScore(): ScoreResult {
    const weight = 15;
    let score = 0;
    const details: string[] = [];
    
    const rsi = this.stockData.rsi;
    const macd = this.stockData.macd;
    const price = this.stockData.price;
    const historical = this.stockData.historical || [];

    // RSI (5 points)
    if (rsi !== null && rsi !== undefined) {
      if (rsi >= 30 && rsi <= 50) {
        score += 5;
        details.push(`RSI ${rsi.toFixed(1)} - favorable zone (+5)`);
      } else if (rsi > 50 && rsi <= 70) {
        score += 3;
        details.push(`RSI ${rsi.toFixed(1)} - neutral (+3)`);
      } else if (rsi < 30) {
        score += 4;
        details.push(`RSI ${rsi.toFixed(1)} - oversold, bounce potential (+4)`);
      } else if (rsi > 70) {
        score += 1;
        details.push(`RSI ${rsi.toFixed(1)} - overbought, caution (+1)`);
      }
    }

    // MACD (5 points)
    if (macd === 'Bullish') {
      score += 5;
      details.push('MACD Bullish (+5)');
    } else if (macd === 'Neutral') {
      score += 2;
      details.push('MACD Neutral (+2)');
    } else {
      details.push('MACD Bearish (0)');
    }

    // ROC - price momentum (5 points)
    if (historical.length >= 10) {
      const currentPrice = historical[historical.length - 1]?.price || price;
      const price10DaysAgo = historical[Math.max(0, historical.length - 11)]?.price || currentPrice;
      const roc = ((currentPrice - price10DaysAgo) / price10DaysAgo) * 100;
      
      if (roc > 5) {
        score += 5;
        details.push(`Strong momentum +${roc.toFixed(1)}% (+5)`);
      } else if (roc > 0) {
        score += 3;
        details.push(`Positive momentum +${roc.toFixed(1)}% (+3)`);
      } else if (roc > -5) {
        score += 1;
        details.push(`Slight negative ${roc.toFixed(1)}% (+1)`);
      } else {
        details.push(`Strong negative ${roc.toFixed(1)}% (0)`);
      }
    }

    return {
      category: 'Momentum',
      score: Math.min(score, weight),
      maxScore: weight,
      weight,
      emoji: this.getEmoji(score, weight),
      details
    };
  }

  private calculateVolumeScore(): ScoreResult {
    const weight = 15;
    let score = 0;
    const details: string[] = [];
    
    const avgVolume = this.stockData.avgVolume;
    const currentVolume = this.stockData.volume;
    const historical = this.stockData.historical || [];

    // Volume vs average (8 points)
    if (avgVolume && currentVolume) {
      const ratio = currentVolume / avgVolume;
      if (ratio > 1.5) {
        score += 8;
        details.push(`Volume ${(ratio * 100).toFixed(0)}% above avg (+8)`);
      } else if (ratio > 1.2) {
        score += 5;
        details.push(`Volume ${(ratio * 100).toFixed(0)}% above avg (+5)`);
      } else if (ratio > 0.8) {
        score += 3;
        details.push(`Volume at average levels (+3)`);
      } else {
        details.push(`Volume below average (0)`);
      }
    }

    // Price-volume confirmation (7 points)
    if (historical.length >= 5) {
      const recentPrices = historical.slice(-5).map((d: any) => d.price);
      const recentVolumes = historical.slice(-5).map((d: any) => d.volume);
      
      if (recentPrices.length >= 5 && recentVolumes.length >= 5) {
        const priceUp = recentPrices[4] > recentPrices[0];
        const volumeUp = recentVolumes[4] > recentVolumes[0];
        
        if (priceUp && volumeUp) {
          score += 7;
          details.push('Price & volume rising - strong confirmation (+7)');
        } else if (priceUp && !volumeUp) {
          score += 3;
          details.push('Price rising, volume falling - weak (+3)');
        } else if (!priceUp && volumeUp) {
          score += 2;
          details.push('Price falling, volume rising - accumulation? (+2)');
        } else {
          details.push('Price & volume falling (0)');
        }
      }
    }

    return {
      category: 'Volume',
      score: Math.min(score, weight),
      maxScore: weight,
      weight,
      emoji: this.getEmoji(score, weight),
      details
    };
  }

  private calculateValuationScore(): ScoreResult {
    const weight = 15;
    let score = 0;
    const details: string[] = [];
    
    const pe = this.fundamentals?.peRatio;
    const peg = this.fundamentals?.pegRatio;
    const evEbitda = this.fundamentals?.evEbitda;

    // P/E (7 points)
    if (pe !== null && pe !== undefined && pe > 0) {
      if (pe < 10) {
        score += 7;
        details.push(`P/E ${pe.toFixed(1)}x - undervalued (+7)`);
      } else if (pe < 20) {
        score += 5;
        details.push(`P/E ${pe.toFixed(1)}x - fair (+5)`);
      } else if (pe < 35) {
        score += 2;
        details.push(`P/E ${pe.toFixed(1)}x - slightly high (+2)`);
      } else {
        details.push(`P/E ${pe.toFixed(1)}x - overvalued (0)`);
      }
    } else {
      details.push('P/E not available (0)');
    }

    // PEG (4 points)
    if (peg !== null && peg !== undefined && peg > 0) {
      if (peg < 1) {
        score += 4;
        details.push(`PEG ${peg.toFixed(2)} - undervalued (+4)`);
      } else if (peg < 2) {
        score += 2;
        details.push(`PEG ${peg.toFixed(2)} - fair (+2)`);
      } else {
        details.push(`PEG ${peg.toFixed(2)} - expensive (0)`);
      }
    }

    // EV/EBITDA (4 points)
    if (evEbitda !== null && evEbitda !== undefined && evEbitda > 0) {
      if (evEbitda < 10) {
        score += 4;
        details.push(`EV/EBITDA ${evEbitda.toFixed(1)}x - attractive (+4)`);
      } else if (evEbitda < 20) {
        score += 2;
        details.push(`EV/EBITDA ${evEbitda.toFixed(1)}x - fair (+2)`);
      } else {
        details.push(`EV/EBITDA ${evEbitda.toFixed(1)}x - expensive (0)`);
      }
    }

    return {
      category: 'Valuation',
      score: Math.min(score, weight),
      maxScore: weight,
      weight,
      emoji: this.getEmoji(score, weight),
      details
    };
  }

  private calculateFundamentalScore(): ScoreResult {
    const weight = 20;
    let score = 0;
    const details: string[] = [];
    
    const revenueGrowth = this.fundamentals?.revenueGrowth;
    const profitMargin = this.fundamentals?.profitMargin;
    const debtRatio = this.fundamentals?.debtRatio;
    const roic = this.fundamentals?.roic;

    // Revenue Growth (5 points)
    if (revenueGrowth !== null && revenueGrowth !== undefined) {
      if (revenueGrowth > 25) {
        score += 5;
        details.push(`Revenue growth ${revenueGrowth.toFixed(1)}% - exceptional (+5)`);
      } else if (revenueGrowth > 15) {
        score += 4;
        details.push(`Revenue growth ${revenueGrowth.toFixed(1)}% - strong (+4)`);
      } else if (revenueGrowth > 5) {
        score += 2;
        details.push(`Revenue growth ${revenueGrowth.toFixed(1)}% - moderate (+2)`);
      } else if (revenueGrowth > 0) {
        score += 1;
        details.push(`Revenue growth ${revenueGrowth.toFixed(1)}% - weak (+1)`);
      } else {
        details.push(`Revenue growth ${revenueGrowth.toFixed(1)}% - negative (0)`);
      }
    }

    // Profit Margin (5 points)
    if (profitMargin !== null && profitMargin !== undefined) {
      if (profitMargin > 25) {
        score += 5;
        details.push(`Profit margin ${profitMargin.toFixed(1)}% - excellent (+5)`);
      } else if (profitMargin > 15) {
        score += 3;
        details.push(`Profit margin ${profitMargin.toFixed(1)}% - good (+3)`);
      } else if (profitMargin > 5) {
        score += 1;
        details.push(`Profit margin ${profitMargin.toFixed(1)}% - average (+1)`);
      } else {
        details.push(`Profit margin ${profitMargin.toFixed(1)}% - low (0)`);
      }
    }

    // ROIC (5 points)
    if (roic !== null && roic !== undefined) {
      if (roic > 20) {
        score += 5;
        details.push(`ROIC ${roic.toFixed(1)}% - excellent (+5)`);
      } else if (roic > 12) {
        score += 3;
        details.push(`ROIC ${roic.toFixed(1)}% - good (+3)`);
      } else if (roic > 8) {
        score += 1;
        details.push(`ROIC ${roic.toFixed(1)}% - moderate (+1)`);
      } else {
        details.push(`ROIC ${roic.toFixed(1)}% - low (0)`);
      }
    }

    // Debt/Equity (5 points)
    if (debtRatio !== null && debtRatio !== undefined && debtRatio > 0) {
      if (debtRatio < 30) {
        score += 5;
        details.push(`Debt/Equity ${debtRatio.toFixed(1)}% - healthy (+5)`);
      } else if (debtRatio < 50) {
        score += 3;
        details.push(`Debt/Equity ${debtRatio.toFixed(1)}% - acceptable (+3)`);
      } else if (debtRatio < 70) {
        score += 1;
        details.push(`Debt/Equity ${debtRatio.toFixed(1)}% - elevated (+1)`);
      } else {
        details.push(`Debt/Equity ${debtRatio.toFixed(1)}% - high debt (0)`);
      }
    }

    return {
      category: 'Fundamentals',
      score: Math.min(score, weight),
      maxScore: weight,
      weight,
      emoji: this.getEmoji(score, weight),
      details
    };
  }

  private calculateRiskScore(): ScoreResult {
    const weight = 5;
    let score = 0;
    const details: string[] = [];
    
    const volatility = this.stockData.volatility;
    const beta = this.fundamentals?.beta;
    const price = this.stockData.price;
    const dayLow = this.stockData.dayLow;

    // Beta (2 points)
    if (beta !== null && beta !== undefined && beta > 0) {
      if (beta < 0.8) {
        score += 2;
        details.push(`Beta ${beta.toFixed(2)} - low volatility (+2)`);
      } else if (beta < 1.2) {
        score += 1.5;
        details.push(`Beta ${beta.toFixed(2)} - market average (+1.5)`);
      } else {
        details.push(`Beta ${beta.toFixed(2)} - high volatility (0)`);
      }
    }

    // Volatility (2 points)
    if (volatility !== null && volatility !== undefined) {
      const volPct = volatility * 100;
      if (volPct < 25) {
        score += 2;
        details.push(`Volatility ${volPct.toFixed(1)}% - low (+2)`);
      } else if (volPct < 40) {
        score += 1;
        details.push(`Volatility ${volPct.toFixed(1)}% - moderate (+1)`);
      } else {
        details.push(`Volatility ${volPct.toFixed(1)}% - high (0)`);
      }
    }

    // Drawdown (1 point)
    if (price && dayLow) {
      const drawdown = ((price - dayLow) / price) * 100;
      if (drawdown < 3) {
        score += 1;
        details.push(`Drawdown ${drawdown.toFixed(1)}% - low (+1)`);
      } else {
        details.push(`Drawdown ${drawdown.toFixed(1)}% - high (0)`);
      }
    }

    return {
      category: 'Risk',
      score: Math.min(score, weight),
      maxScore: weight,
      weight,
      emoji: this.getEmoji(score, weight),
      details
    };
  }

  private calculateMarketScore(): ScoreResult {
    const weight = 10;
    let score = 0;
    const details: string[] = [];
    
    const trend = this.stockData.trend;
    const price = this.stockData.price;
    const sma20 = this.stockData.sma20;
    
    // Relative to MA20 (5 points)
    if (price && sma20) {
      const relStrength = ((price - sma20) / sma20) * 100;
      if (relStrength > 5) {
        score += 5;
        details.push(`Price ${relStrength.toFixed(1)}% above MA20 - strong (+5)`);
      } else if (relStrength > 2) {
        score += 3;
        details.push(`Price ${relStrength.toFixed(1)}% above MA20 - good (+3)`);
      } else if (relStrength > -2) {
        score += 1;
        details.push(`Price near MA20 - neutral (+1)`);
      } else {
        details.push(`Price below MA20 - weak (0)`);
      }
    }

    // Trend strength (5 points)
    if (trend === 'Uptrend') {
      score += 5;
      details.push('In uptrend vs market (+5)');
    } else if (trend === 'Sideways') {
      score += 2;
      details.push('Sideways vs market (+2)');
    } else {
      details.push('In downtrend vs market (0)');
    }

    return {
      category: 'Market/Sector',
      score: Math.min(score, weight),
      maxScore: weight,
      weight,
      emoji: this.getEmoji(score, weight),
      details
    };
  }

  public getScore(): StockScore {
    const trend = this.calculateTrendScore();
    const momentum = this.calculateMomentumScore();
    const volume = this.calculateVolumeScore();
    const valuation = this.calculateValuationScore();
    const fundamentals = this.calculateFundamentalScore();
    const risk = this.calculateRiskScore();
    const market = this.calculateMarketScore();

    const totalScore = Math.round(
    trend.score + 
    momentum.score + 
    volume.score + 
    valuation.score + 
    fundamentals.score + 
    risk.score + 
    market.score
  );

  // NEW THRESHOLDS:
  // 80-100 = STRONG BUY
  // 65-79 = BUY
  // 50-64 = HOLD
  // 35-49 = SELL
  // 0-34 = STRONG SELL
  
  let recommendation: 'STRONG BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG SELL';
  let riskLevel: 'Low' | 'Low-Moderate' | 'Moderate' | 'High' | 'Very High';

  if (totalScore >= 80) {
    recommendation = 'STRONG BUY';
    riskLevel = 'Low';
  } else if (totalScore >= 65) {
    recommendation = 'BUY';
    riskLevel = 'Low-Moderate';
  } else if (totalScore >= 50) {
    recommendation = 'HOLD';
    riskLevel = 'Moderate';
  } else if (totalScore >= 35) {
    recommendation = 'SELL';
    riskLevel = 'High';
  } else {
    recommendation = 'STRONG SELL';
    riskLevel = 'Very High';
  }

    const explanation = this.generateExplanation(trend, momentum, volume, valuation, fundamentals, risk, market);

    return {
      totalScore,
      recommendation,
      riskLevel,
      scores: {
        trend,
        momentum,
        volume,
        valuation,
        fundamentals,
        risk,
        market
      },
      explanation,
      categoryBreakdown: [
        trend,
        momentum,
        volume,
        valuation,
        fundamentals,
        risk,
        market
      ]
    };
  }

  private generateExplanation(
    trend: ScoreResult,
    momentum: ScoreResult,
    volume: ScoreResult,
    valuation: ScoreResult,
    fundamentals: ScoreResult,
    risk: ScoreResult,
    market: ScoreResult
  ): string {
    const parts: string[] = [];
    
    if (trend.score / trend.maxScore >= 0.8) {
      parts.push('Strong uptrend with price above key moving averages.');
    } else if (trend.score / trend.maxScore >= 0.6) {
      parts.push('Moderate uptrend, price near moving averages.');
    } else {
      parts.push('Weak trend, price below key moving averages.');
    }

    if (momentum.score / momentum.maxScore >= 0.8) {
      parts.push('Strong momentum with bullish indicators.');
    } else if (momentum.score / momentum.maxScore >= 0.6) {
      parts.push('Positive momentum, indicators are favorable.');
    } else {
      parts.push('Weak momentum, bearish signals detected.');
    }

    if (volume.score / volume.maxScore >= 0.8) {
      parts.push('Volume confirms the trend with strong buying interest.');
    } else if (volume.score / volume.maxScore >= 0.6) {
      parts.push('Volume is supportive of the current trend.');
    } else {
      parts.push('Low volume suggests lack of conviction.');
    }

    if (valuation.score / valuation.maxScore >= 0.8) {
      parts.push('Valuation is attractive, stock appears undervalued.');
    } else if (valuation.score / valuation.maxScore >= 0.6) {
      parts.push('Valuation is fair, reasonably priced.');
    } else {
      parts.push('Valuation is expensive, caution advised.');
    }

    if (fundamentals.score / fundamentals.maxScore >= 0.8) {
      parts.push('Strong fundamentals with excellent growth and profitability.');
    } else if (fundamentals.score / fundamentals.maxScore >= 0.6) {
      parts.push('Solid fundamentals, good financial health.');
    } else {
      parts.push('Weak fundamentals, financial concerns exist.');
    }

    if (risk.score / risk.maxScore >= 0.8) {
      parts.push('Low risk profile, stable stock.');
    } else if (risk.score / risk.maxScore >= 0.6) {
      parts.push('Moderate risk, manageable volatility.');
    } else {
      parts.push('High risk, significant volatility or drawdown risk.');
    }

    if (market.score / market.maxScore >= 0.8) {
      parts.push('Strong relative performance vs market.');
    } else if (market.score / market.maxScore >= 0.6) {
      parts.push('Performance in line with market.');
    } else {
      parts.push('Underperforming relative to market.');
    }

    return parts.join(' ');
  }

  public getScoreText(langKey: string): string {
    const score = this.getScore();
    const isChinese = langKey === 'Traditional Chinese' || langKey === 'Simplified Chinese';
    
    const lines: string[] = [];
    
    // Header
    lines.push(isChinese ? '═══════════════════════════════════════' : '═══════════════════════════════════════');
    lines.push(isChinese 
      ? `📊 VibeAi ${score.recommendation} 評分: ${score.totalScore}/100` 
      : `📊 VibeAi ${score.recommendation} Score: ${score.totalScore}/100`);
    lines.push(isChinese ? '═══════════════════════════════════════' : '═══════════════════════════════════════');
    lines.push('');
    
    // Category breakdown
    const categories = [
      { key: 'trend', label: isChinese ? '趨勢' : 'Trend', weight: 20 },
      { key: 'momentum', label: isChinese ? '動量' : 'Momentum', weight: 15 },
      { key: 'volume', label: 'Volume', weight: 15 },
      { key: 'valuation', label: isChinese ? '估值' : 'Valuation', weight: 15 },
      { key: 'fundamentals', label: isChinese ? '基本面' : 'Fundamentals', weight: 20 },
      { key: 'risk', label: isChinese ? '風險' : 'Risk', weight: 5 },
      { key: 'market', label: isChinese ? '市場/板塊' : 'Market/Sector', weight: 10 },
    ];
    
    for (const cat of categories) {
      const data = score.scores[cat.key as keyof typeof score.scores];
      if (data) {
        lines.push(`${data.emoji} ${cat.label}: ${data.score.toFixed(1)}/${data.weight}`);
      }
    }
    
    lines.push('');
    lines.push(isChinese ? '📝 分析摘要:' : '📝 Analysis Summary:');
    lines.push(score.explanation);
    lines.push('');
    lines.push(isChinese ? `⚠️ 風險評級: ${score.riskLevel}` : `⚠️ Risk Rating: ${score.riskLevel}`);
    lines.push(isChinese ? '═══════════════════════════════════════' : '═══════════════════════════════════════');
    
    return lines.join('\n');
  }
}