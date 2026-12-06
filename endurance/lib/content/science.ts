// The principles behind the plan, with sources. "strength" says how solid the
// evidence is, so the app never oversells a coaching convention as settled science.

export interface Principle {
  name: string;
  plain: string;
  inThisApp: string;
  strength: "strong" | "moderate" | "convention";
  sources: string[];
}

export const PRINCIPLES: Principle[] = [
  {
    name: "Mostly easy, some hard (80/20)",
    plain:
      "Well-trained endurance athletes do roughly 80% of their sessions easy and about 20% hard. Easy work builds the engine; a small dose of hard work sharpens it.",
    inThisApp: "Every week is checked so hard minutes stay at or under 20% of your endurance time. Most weeks land well below that.",
    strength: "moderate",
    sources: [
      "Seiler S. (2010). What is best practice for training intensity and duration distribution in endurance athletes? Int J Sports Physiol Perform, 5(3), 276-291.",
      "Stöggl T, Sperlich B. (2014). Polarized training has greater impact on key endurance variables than threshold, high intensity, or high volume training. Front Physiol, 5, 33.",
    ],
  },
  {
    name: "Gradual progression with cutback weeks",
    plain: "Volume grows a little at a time, and every 3rd or 4th week is lighter so your body can absorb the work.",
    inThisApp:
      "Load weeks grow about 7% (never more than 10%). Every 4th week is a cutback at about 70%, or every 3rd week if you're 45 or older. Long sessions grow by at most 15 min (run) or 30 min (ride) a week.",
    strength: "convention",
    sources: [
      "The '10% rule' is a coaching convention. One trial found no injury difference vs. a faster progression in novice runners: Buist I, et al. (2008). Am J Sports Med, 36(1), 33-39.",
      "Large jumps do appear risky: Nielsen RO, et al. (2014). Excessive progression in weekly running distance and risk of running-related injuries. J Orthop Sports Phys Ther, 44(10), 739-747.",
      "Gabbett TJ. (2016). The training-injury prevention paradox. Br J Sports Med, 50(5), 273-280.",
    ],
  },
  {
    name: "Taper",
    plain: "In the last ~2 weeks, cut volume by roughly half but keep some intensity. Fatigue drops faster than fitness does.",
    inThisApp: "Taper weeks run at about 75% then 55% of your biggest weeks (one 65% week for a 70.3), with short race-effort sharpeners.",
    strength: "strong",
    sources: ["Bosquet L, et al. (2007). Effects of tapering on performance: a meta-analysis. Med Sci Sports Exerc, 39(8), 1358-1365."],
  },
  {
    name: "Strength training for endurance athletes",
    plain: "Heavy-ish strength work improves running and cycling economy and lowers injury risk.",
    inThisApp: "Two 20-25 min strength sessions a week in base and build, one in peak and taper.",
    strength: "strong",
    sources: [
      "Rønnestad BR, Mujika I. (2014). Optimizing strength training for running and cycling endurance performance: a review. Scand J Med Sci Sports, 24(4), 603-612.",
      "Lauersen JB, Bertelsen DM, Andersen LB. (2014). The effectiveness of exercise interventions to prevent sports injuries: a systematic review and meta-analysis. Br J Sports Med, 48(11), 871-877.",
    ],
  },
  {
    name: "Fitness fades slowly at first",
    plain: "A week off costs very little aerobic fitness. Meaningful losses take 2-4 weeks. So a missed week is a blip, not a restart.",
    inThisApp: "After time off, the plan restarts at about 95% (under 5 days), 80% (5-9 days), 65% (10-20 days) or 50% (3+ weeks) of where you were, with an easy re-entry week.",
    strength: "moderate",
    sources: ["Mujika I, Padilla S. (2000). Detraining: loss of training-induced physiological and performance adaptations. Part I & II. Sports Med, 30(2), 79-87 and 30(3), 145-154."],
  },
  {
    name: "Listen to how you feel",
    plain: "Simple daily ratings of sleep, energy and soreness track how you're coping with training as well as or better than many lab measures.",
    inThisApp: "The 10-second readiness check can suggest an easier or shorter session when you're run down.",
    strength: "moderate",
    sources: [
      "Saw AE, Main LC, Gastin PB. (2016). Monitoring the athlete training response: subjective self-reported measures trump commonly used objective measures: a systematic review. Br J Sports Med, 50(5), 281-291.",
    ],
  },
  {
    name: "Train your gut",
    plain: "Your gut adapts to taking in carbs during exercise. Practising race fueling in training reduces stomach problems on race day.",
    inThisApp: "Sessions over 75 min include a fueling target.",
    strength: "moderate",
    sources: ["Jeukendrup AE. (2017). Training the gut for athletes. Sports Med, 47(Suppl 1), 101-110."],
  },
  {
    name: "Brick sessions",
    plain: "Running straight off the bike trains the awkward switch from cycling to running.",
    inThisApp: "In build and peak, your long ride ends with a 15-20 min run.",
    strength: "convention",
    sources: ["Long-standing triathlon coaching practice. Controlled research on brick training is limited."],
  },
  {
    name: "Minimum effective dose",
    plain: "The plan aims for the least training that still gets you to the start line ready, not the most you could possibly do.",
    inThisApp:
      "Peak weeks target about 5 h (marathon, finish), 6.5 h (marathon, time goal), 7-9.5 h (70.3) and 11-14 h (Ironman), capped at the time you said you have.",
    strength: "convention",
    sources: ["Based on common low-volume age-group plans. Individual needs vary; these numbers are tunable in the plan engine."],
  },
];
