//+------------------------------------------------------------------+
//|  TeylrCRT.mq5  —  إكسبيرت شروط تيّر (CRT)                          |
//|                                                                  |
//|  بيدخل الصفقة لما أربع شروط من قواعد تيّر يتحققوا كلهم:            |
//|   1) سحب سيولة: ذيل بيخرج بره قمة/قاع المدى وبيقفل جوه تاني.       |
//|   2) رجوع للمنطقة: إغلاق رجع جوه النطاق بين CRL و CRH.             |
//|   3) فجوة سعرية: فجوة سعرية (FVG) في اتجاه السيت أب لسه ما اتغطتش. |
//|   4) إغلاق بره المدى: إغلاق بره النطاق (ده انقلاب التسليم).        |
//|                                                                  |
//|  اللي الإكسبيرت ده ما بيعملهوش، ومكتوب هنا عن قصد:                 |
//|   - مفيش ضمان ربح، ومفيش توقع، ومفيش نسبة نجاح مضمونة.             |
//|   - مش بيعرف الأخبار ولا بيعرف يقفل قبلها.                         |
//|   - مفيش مارتينجال، مفيش جريد، مفيش تبريد، مفيش مضاعفة لوت بعد خسارة.|
//|     صفقة واحدة بس في نفس الوقت، وده مبدأ مش إعداد.                 |
//|                                                                  |
//|  لازم تجربه على حساب ديمو شهر قبل أي حساب حقيقي.                   |
//+------------------------------------------------------------------+
#property copyright "Teylr"
#property version   "1.00"
#property description "أربع شروط CRT مع حدود مخاطرة صارمة. صفقة واحدة في الوقت. مفيش مارتينجال."
#property strict

#include <Trade\Trade.mqh>

//--- مدخلات المستخدم
input group            "الفريم والشروط"
input ENUM_TIMEFRAMES  InpTimeframe      = PERIOD_H4;   // فريم الشغل
input bool             InpRequireAllFour = true;        // لازم الأربع شروط كلهم
input int              InpRangeLookback  = 24;          // كام شمعة نبحث فيها عن السحب
input int              InpGapLookback    = 80;          // كام شمعة نبحث فيها عن الفجوة

input group            "المخاطرة"
input bool             InpUseRiskPercent = true;        // حساب اللوت بنسبة مخاطرة
input double           InpRiskPercent    = 0.5;         // نسبة المخاطرة لكل صفقة %
input double           InpFixedLot       = 0.01;        // لوت ثابت (لو النسبة مقفولة)
input double           InpMaxDailyLossPct= 2.0;         // أقصى خسارة يومية % (بعدها يقفل اليوم)
input int              InpMaxTradesPerDay= 3;           // أقصى عدد صفقات في اليوم
input int              InpSlippagePoints = 30;          // الانزلاق المسموح بالنقاط

input group            "الوقف والهدف"
input bool             InpUseAtrStop     = true;        // الوقف بمسافة ATR
input int              InpAtrPeriod      = 14;          // فترة ATR
input double           InpAtrMult        = 1.5;         // مضاعف ATR للوقف
input int              InpFixedStopPoints= 300;         // وقف ثابت بالنقاط (لو ATR مقفول)
input double           InpRewardRatio    = 2.0;         // الهدف = الوقف × الرقم ده
input bool             InpUseTrailing    = false;       // تريلينج ستوب
input int              InpTrailStartPoints= 300;        // يبدأ التريلينج بعد كام نقطة ربح
input int              InpTrailStepPoints = 100;        // مسافة التريلينج بالنقاط

input group            "الفلتر"
input string           InpSymbolFilter   = "XAUUSD";    // الرمز المسموح (فاضي = أي رمز)
input int              InpMaxSpreadPoints= 60;          // أقصى سبريد بالنقاط
input bool             InpUseHours       = false;       // فلتر ساعات التداول
input int              InpStartHour      = 8;           // من الساعة (توقيت السيرفر)
input int              InpEndHour        = 20;          // لآخر ساعة (توقيت السيرفر)
input long             InpMagic          = 20261224;    // رقم سحري

//--- حالة داخلية
CTrade   trade;
double   g_dayStartBalance = 0.0;
int      g_dayTrades       = 0;
bool     g_dayBlocked      = false;
int      g_dayStamp        = -1;

//+------------------------------------------------------------------+
int OnInit()
{
   if(InpRiskPercent <= 0 && InpUseRiskPercent)
   {
      Print("تيّلر: نسبة المخاطرة لازم تكون أكبر من صفر.");
      return(INIT_PARAMETERS_INCORRECT);
   }
   if(InpMaxDailyLossPct <= 0)
   {
      Print("تيّلر: لازم تحدد أقصى خسارة يومية. الإكسبيرت مش هيشتغل من غيرها.");
      return(INIT_PARAMETERS_INCORRECT);
   }
   if(InpRewardRatio <= 0)
   {
      Print("تيّلر: نسبة الهدف للوقف لازم تكون أكبر من صفر.");
      return(INIT_PARAMETERS_INCORRECT);
   }
   trade.SetExpertMagicNumber(InpMagic);
   trade.SetDeviationInPoints(InpSlippagePoints);
   trade.SetTypeFillingBySymbol(_Symbol);

   if(StringLen(InpSymbolFilter) > 0 && StringFind(_Symbol, InpSymbolFilter) < 0)
      Print("تيّلر: تنبيه — الرمز الحالي ", _Symbol, " مش مطابق للرمز المضبوط ", InpSymbolFilter, ". الإكسبيرت مش هيتداول.");

   ResetDayIfNeeded(true);
   Print("تيّلر: الإكسبيرت اشتغل. الفريم ", EnumToString(InpTimeframe),
         " · مخاطرة ", DoubleToString(InpRiskPercent, 2), "% · أقصى خسارة يومية ",
         DoubleToString(InpMaxDailyLossPct, 2), "% · أقصى صفقات ", InpMaxTradesPerDay);
   Print("تيّلر: تنبيه — ده مش ضمان ربح. جرّبه على ديمو شهر الأول.");
   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   Print("تيّلر: الإكسبيرت وقف. السبب: ", reason);
}

//+------------------------------------------------------------------+
//| بداية يوم جديد (بتوقيت السيرفر)                                   |
//+------------------------------------------------------------------+
void ResetDayIfNeeded(const bool force)
{
   MqlDateTime t;
   TimeToStruct(TimeCurrent(), t);
   int stamp = t.year * 10000 + t.mon * 100 + t.day;
   if(force || stamp != g_dayStamp)
   {
      g_dayStamp        = stamp;
      g_dayStartBalance = AccountInfoDouble(ACCOUNT_BALANCE);
      g_dayTrades       = 0;
      g_dayBlocked      = false;
      Print("تيّلر: يوم جديد. رصيد البداية ", DoubleToString(g_dayStartBalance, 2), " — التداول مفتوح.");
   }
}

//+------------------------------------------------------------------+
bool OurPositionExists()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) == _Symbol &&
         PositionGetInteger(POSITION_MAGIC) == InpMagic)
         return(true);
   }
   return(false);
}

//+------------------------------------------------------------------+
double CurrentSpreadPoints()
{
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   if(point <= 0) return(1e9);
   return((ask - bid) / point);
}

//+------------------------------------------------------------------+
bool InsideTradingHours()
{
   if(!InpUseHours) return(true);
   MqlDateTime t;
   TimeToStruct(TimeCurrent(), t);
   if(InpStartHour == InpEndHour) return(true);
   if(InpStartHour < InpEndHour)
      return(t.hour >= InpStartHour && t.hour < InpEndHour);
   return(t.hour >= InpStartHour || t.hour < InpEndHour);
}

//+------------------------------------------------------------------+
//| الفجوة السعرية: شمعة بين شمعتين فيها فراغ بين الهاي واللو          |
//+------------------------------------------------------------------+
bool FindGap(const int shiftStart, const int shiftEnd, const int dir, double &gapLo, double &gapHi, datetime &gapTime)
{
   // dir: +1 فجوة صاعدة (لو الشمعة الحالية أعلى من قاع اللي قبلها بشرط)، -1 هابطة
   for(int i = shiftStart; i <= shiftEnd; i++)
   {
      double h1 = iHigh(_Symbol, InpTimeframe, i + 2);
      double l1 = iLow(_Symbol, InpTimeframe, i + 2);
      double h0 = iHigh(_Symbol, InpTimeframe, i);
      double l0 = iLow(_Symbol, InpTimeframe, i);
      if(dir > 0 && l0 > h1)
      {
         gapLo = h1; gapHi = l0; gapTime = iTime(_Symbol, InpTimeframe, i);
         return(true);
      }
      if(dir < 0 && h0 < l1)
      {
         gapLo = h0; gapHi = l1; gapTime = iTime(_Symbol, InpTimeframe, i);
         return(true);
      }
   }
   return(false);
}

bool GapFilled(const int shiftStart, const double gapLo, const double gapHi)
{
   for(int i = shiftStart; i >= 1; i--)
   {
      double h = iHigh(_Symbol, InpTimeframe, i);
      double l = iLow(_Symbol, InpTimeframe, i);
      if(h >= gapLo && l <= gapHi) return(true);
   }
   return(false);
}

//+------------------------------------------------------------------+
//| حساب الشروط الأربعة على الشموع المقفولة بس                         |
//+------------------------------------------------------------------+
bool EvaluateSetup(int &dir, string &why)
{
   dir = 0; why = "";
   int need = MathMax(InpRangeLookback, 30) + 3;
   if(Bars(_Symbol, InpTimeframe) < need)
   {
      why = "مفيش شموع كفاية على الفريم ده";
      return(false);
   }

   // المدى من الشمعة المقفولة اللي قبل الأخيرة (نفس قاعدة الشارت)
   double rangeHigh = iHigh(_Symbol, InpTimeframe, 2);
   double rangeLow  = iLow(_Symbol, InpTimeframe, 2);

   // 1) سحب سيولة
   int    sweepIdx = -1, sweepDir = 0;
   double sweepWick = 0.0;
   for(int i = 1; i <= InpRangeLookback; i++)
   {
      double h = iHigh(_Symbol, InpTimeframe, i);
      double l = iLow(_Symbol, InpTimeframe, i);
      double c = iClose(_Symbol, InpTimeframe, i);
      if(l < rangeLow && c > rangeLow)   { sweepIdx = i; sweepDir = +1; sweepWick = l; break; }
      if(h > rangeHigh && c < rangeHigh) { sweepIdx = i; sweepDir = -1; sweepWick = h; break; }
   }
   if(sweepIdx < 0) { why = "مفيش سحب سيولة في آخر " + IntegerToString(InpRangeLookback) + " شمعة"; return(false); }

   // 2) رجوع للمنطقة
   int reentryIdx = -1;
   for(int i = sweepIdx; i >= 1; i--)
   {
      double c = iClose(_Symbol, InpTimeframe, i);
      if(c >= rangeLow && c <= rangeHigh) { reentryIdx = i; break; }
   }
   if(reentryIdx < 0) { why = "في سحب بس لسه ما رجعش جوه النطاق"; return(false); }

   // 3) فجوة سعرية في اتجاه السيت أب
   double gapLo = 0, gapHi = 0; datetime gapTime = 0;
   bool hasGap = FindGap(1, InpGapLookback, sweepDir, gapLo, gapHi, gapTime);
   bool gapOpen = false;
   if(hasGap && gapTime >= iTime(_Symbol, InpTimeframe, sweepIdx))
      gapOpen = !GapFilled(sweepIdx, gapLo, gapHi);
   if(!gapOpen) { why = "في سحب ورجوع بس مفيش فجوة مفتوحة في الاتجاه"; return(false); }

   // 4) إغلاق بره المدى
   int closeOutIdx = -1, closeOutDir = 0;
   for(int i = 1; i <= InpRangeLookback; i++)
   {
      double c = iClose(_Symbol, InpTimeframe, i);
      if(c > rangeHigh) { closeOutIdx = i; closeOutDir = +1; break; }
      if(c < rangeLow)  { closeOutIdx = i; closeOutDir = -1; break; }
   }
   if(closeOutIdx < 0) { why = "مفيش إغلاق بره المدى في آخر " + IntegerToString(InpRangeLookback) + " شمعة"; return(false); }

   dir = (sweepDir > 0 ? +1 : -1);
   why = "سحب سيولة " + (sweepDir > 0 ? "تحت " : "فوق ") + DoubleToString(sweepWick, _Digits) +
         " ورجوع جوه النطاق " + DoubleToString(rangeLow, _Digits) + " – " + DoubleToString(rangeHigh, _Digits) +
         " وفجوة مفتوحة " + DoubleToString(gapLo, _Digits) + " – " + DoubleToString(gapHi, _Digits) +
         " وإغلاق بره المدى " + (closeOutDir > 0 ? "فوق" : "تحت");
   return(true);
}

//+------------------------------------------------------------------+
double StopDistancePrice()
{
   static int atrHandle = INVALID_HANDLE;
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);

   if(InpUseAtrStop)
   {
      if(atrHandle == INVALID_HANDLE)
         atrHandle = iATR(_Symbol, InpTimeframe, InpAtrPeriod);
      if(atrHandle != INVALID_HANDLE)
      {
         double buf[];
         ArraySetAsSeries(buf, true);
         if(CopyBuffer(atrHandle, 0, 0, 2, buf) == 2 && buf[1] > 0)
            return(buf[1] * InpAtrMult);
      }
   }
   return(InpFixedStopPoints * point);
}

//+------------------------------------------------------------------+
double LotsForRisk(const double stopDistance)
{
   double lotStep  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double lotMin   = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double lotMax   = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   if(lotStep <= 0) lotStep = 0.01;

   if(!InpUseRiskPercent)
   {
      double fixed = MathMax(lotMin, MathMin(lotMax, InpFixedLot));
      return(NormalizeDouble(MathFloor(fixed / lotStep) * lotStep, 2));
   }

   double balance = AccountInfoDouble(ACCOUNT_BALANCE);
   double riskCash = balance * InpRiskPercent / 100.0;
   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tickValue <= 0 || tickSize <= 0 || stopDistance <= 0) return(0.0);

   double lossPerLot = (stopDistance / tickSize) * tickValue;
   if(lossPerLot <= 0) return(0.0);

   double lots = riskCash / lossPerLot;
   lots = MathFloor(lots / lotStep) * lotStep;
   lots = MathMax(lotMin, MathMin(lotMax, lots));
   return(NormalizeDouble(lots, 2));
}

//+------------------------------------------------------------------+
void ManageTrailing()
{
   if(!InpUseTrailing) return;
   double point = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic) continue;

      long   type = PositionGetInteger(POSITION_TYPE);
      double open = PositionGetDouble(POSITION_PRICE_OPEN);
      double sl   = PositionGetDouble(POSITION_SL);
      double tp   = PositionGetDouble(POSITION_TP);
      double bid  = SymbolInfoDouble(_Symbol, SYMBOL_BID);
      double ask  = SymbolInfoDouble(_Symbol, SYMBOL_ASK);

      if(type == POSITION_TYPE_BUY)
      {
         double profitPts = (bid - open) / point;
         if(profitPts < InpTrailStartPoints) continue;
         double newSl = bid - InpTrailStepPoints * point;
         if(newSl > sl + point * 0.5)
            trade.PositionModify(ticket, NormalizeDouble(newSl, _Digits), tp);
      }
      else if(type == POSITION_TYPE_SELL)
      {
         double profitPts = (open - ask) / point;
         if(profitPts < InpTrailStartPoints) continue;
         double newSl = ask + InpTrailStepPoints * point;
         if(sl == 0 || newSl < sl - point * 0.5)
            trade.PositionModify(ticket, NormalizeDouble(newSl, _Digits), tp);
      }
   }
}

//+------------------------------------------------------------------+
void CheckDailyLoss()
{
   double equity = AccountInfoDouble(ACCOUNT_EQUITY);
   if(g_dayStartBalance <= 0) return;
   double lossPct = (g_dayStartBalance - equity) / g_dayStartBalance * 100.0;
   if(lossPct >= InpMaxDailyLossPct)
   {
      g_dayBlocked = true;
      Print("تيّلر: وصلنا أقصى خسارة يومية ", DoubleToString(lossPct, 2), "%. التداول مقفول لباقي اليوم.");
      // نقفل أي صفقة مفتوحة لالإكسبيرت عشان الحد يبقى حقيقي مش على الورق
      for(int i = PositionsTotal() - 1; i >= 0; i--)
      {
         ulong ticket = PositionGetTicket(i);
         if(ticket == 0) continue;
         if(PositionGetString(POSITION_SYMBOL) == _Symbol &&
            PositionGetInteger(POSITION_MAGIC) == InpMagic)
         {
            trade.PositionClose(ticket);
            Print("تيّلر: قفلت الصفقة رقم ", ticket, " بعد ما اتخطى حد الخسارة اليومية.");
         }
      }
   }
}

//+------------------------------------------------------------------+
void OnTick()
{
   ResetDayIfNeeded(false);
   CheckDailyLoss();
   ManageTrailing();

   if(g_dayBlocked) return;

   // فلتر الرمز
   if(StringLen(InpSymbolFilter) > 0 && StringFind(_Symbol, InpSymbolFilter) < 0)
   {
      static bool warned = false;
      if(!warned) { Print("تيّلر: الرمز مش مطابق. مش هتداول."); warned = true; }
      return;
   }

   if(!InsideTradingHours()) return;

   double spread = CurrentSpreadPoints();
   if(spread > InpMaxSpreadPoints)
   {
      static datetime lastSpreadLog = 0;
      if(TimeCurrent() - lastSpreadLog > 300)
      {
         Print("تيّلر: السبريد ", DoubleToString(spread, 0), " نقطة أكبر من الحد ",
               IntegerToString(InpMaxSpreadPoints), ". مش هدخل.");
         lastSpreadLog = TimeCurrent();
      }
      return;
   }

   if(OurPositionExists()) return;
   if(g_dayTrades >= InpMaxTradesPerDay) return;

   // شمعة جديدة بس
   static datetime lastBar = 0;
   datetime barTime = iTime(_Symbol, InpTimeframe, 0);
   if(barTime == lastBar) return;

   int dir = 0;
   string why = "";
   if(!EvaluateSetup(dir, why))
   {
      lastBar = barTime;
      return;
   }
   lastBar = barTime;

   double stopDist = StopDistancePrice();
   if(stopDist <= 0) { Print("تيّلر: مسافة الوقف مش محسوبة. مش هدخل."); return; }

   double lots = LotsForRisk(stopDist);
   if(lots <= 0) { Print("تيّلر: اللوت المحسوب صفر. مش هدخل."); return; }

   double price = (dir > 0 ? SymbolInfoDouble(_Symbol, SYMBOL_ASK) : SymbolInfoDouble(_Symbol, SYMBOL_BID));
   double sl = (dir > 0 ? price - stopDist : price + stopDist);
   double tp = (dir > 0 ? price + stopDist * InpRewardRatio : price - stopDist * InpRewardRatio);

   // هل في مارجن كافي؟
   double marginNeeded = 0.0;
   ENUM_ORDER_TYPE otype = (dir > 0 ? ORDER_TYPE_BUY : ORDER_TYPE_SELL);
   if(OrderCalcMargin(otype, _Symbol, lots, price, marginNeeded))
   {
      double freeMargin = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
      if(marginNeeded > freeMargin * 0.8)
      {
         Print("تيّلر: المارجن الحر مش كافي للوت ", DoubleToString(lots, 2),
               " (مطلوب ", DoubleToString(marginNeeded, 2), " والمتاح ", DoubleToString(freeMargin, 2), "). مش هدخل.");
         return;
      }
   }

   string comment = "TeylrCRT";
   bool ok = (dir > 0)
             ? trade.Buy(lots, _Symbol, 0.0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp, _Digits), comment)
             : trade.Sell(lots, _Symbol, 0.0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp, _Digits), comment);

   if(ok)
   {
      g_dayTrades++;
      Print("تيّلر: دخلت ", (dir > 0 ? "شراء" : "بيع"), " بلوت ", DoubleToString(lots, 2),
            " · وقف ", DoubleToString(sl, _Digits), " · هدف ", DoubleToString(tp, _Digits),
            " · السبب: ", why);
   }
   else
   {
      Print("تيّلر: الصفقة ما اتنفذتش. كود الخطأ ", trade.ResultRetcode(),
            " — ", trade.ResultRetcodeDescription());
   }
}
//+------------------------------------------------------------------+
