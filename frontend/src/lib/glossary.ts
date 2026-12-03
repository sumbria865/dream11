// Plain-language cricket glossary used by the offline assistant and commentary simplifier.
export const GLOSSARY: Record<string, { beginner: string; expert: string }> = {
  lbw: {
    beginner: "LBW means leg before wicket. The batter is out if the ball hits their leg or pad when it would have gone on to hit the stumps.",
    expert: "LBW: the ball pitches in line or outside off, strikes the batter in line (or outside off if no shot is offered), and would have hit the stumps. Umpire's Call applies on review.",
  },
  drs: {
    beginner: "DRS is the Decision Review System. A team can ask for a TV replay check of an umpire's decision, and each team has a limited number of reviews.",
    expert: "DRS combines ball tracking, UltraEdge and slow-motion replay. A review that overturns nothing is lost; Umpire's Call keeps the on-field decision when the margin is marginal.",
  },
  "no-ball": {
    beginner: "A no-ball is an illegal delivery, for example when the bowler's foot is over the line. It adds a run and the batting side gets a free hit.",
    expert: "No-ball: front-foot or height violations add one run, the ball is re-bowled, and a front-foot no-ball gives a free hit.",
  },
  wide: {
    beginner: "A wide is a ball too far from the batter to hit. It adds one run and must be bowled again.",
    expert: "A wide adds one run to the total and the delivery is re-bowled. It does not count as a legal ball or as a ball faced.",
  },
  "free hit": {
    beginner: "After a front-foot no-ball the next ball is a free hit. The batter can swing freely because most ways of getting out do not count.",
    expert: "On a free hit the batter can only be dismissed run out, hit the ball twice or obstruct the field.",
  },
  powerplay: {
    beginner: "The powerplay is the first 6 overs of a T20 innings. Only two fielders can stand far from the bat, so scoring is easier.",
    expert: "Overs 1 to 6 with two fielders allowed outside the 30-yard circle. Teams usually score at their highest rate here.",
  },
  dls: {
    beginner: "DLS is the rain rule. If rain cuts overs, it sets a new, fair target for the team batting second.",
    expert: "Duckworth-Lewis-Stern resets the target using runs and wickets in hand as resources. MatchMind only shows DLS numbers when a verified source supplies them.",
  },
  "run rate": {
    beginner: "Run rate is how many runs a team scores per over, on average.",
    expert: "Run rate = runs ÷ overs faced. The required rate is runs still needed ÷ overs left.",
  },
  "strike rate": {
    beginner: "Strike rate shows how fast a batter scores: runs per 100 balls.",
    expert: "Strike rate = (runs ÷ balls faced) × 100.",
  },
  economy: {
    beginner: "Economy rate is how many runs a bowler gives away per over.",
    expert: "Economy = runs conceded ÷ overs bowled, with partial overs counted as balls ÷ 6.",
  },
};

export const COMMENTARY_PHRASES: { match: RegExp; plain: string; term?: string; meaning?: string }[] = [
  { match: /rotate the strike/gi, plain: "score singles", term: "Rotate the strike", meaning: "Scoring singles so both batters keep facing balls." },
  { match: /off-?spinner/gi, plain: "spin bowler", term: "Off-spinner", meaning: "A spin bowler whose ball usually turns from off side to leg side for a right-handed batter." },
  { match: /leg-?spinner/gi, plain: "spin bowler", term: "Leg-spinner", meaning: "A spin bowler whose ball usually turns away from a right-handed batter." },
  { match: /yorker/gi, plain: "ball pitched right at the batter's feet", term: "Yorker", meaning: "A ball aimed at the base of the stumps. Hard to hit." },
  { match: /full toss/gi, plain: "ball that reaches the batter without bouncing", term: "Full toss", meaning: "A delivery that does not bounce before reaching the batter." },
  { match: /good length/gi, plain: "ball that bounces a medium distance from the batter", term: "Good length", meaning: "A bounce point that makes the batter unsure whether to go forward or back." },
  { match: /short of a length/gi, plain: "ball that bounces a bit shorter than ideal", term: "Short of a length", meaning: "Bounces closer to the bowler than a good length, so it rises towards the batter." },
  { match: /googly/gi, plain: "a leg-spinner's trick ball that turns the other way", term: "Googly", meaning: "A leg-spinner's delivery that turns into a right-handed batter instead of away." },
  { match: /dot ball/gi, plain: "ball with no runs", term: "Dot ball", meaning: "A legal delivery on which no runs are scored." },
  { match: /set batter/gi, plain: "batter who has spent time at the crease and is comfortable", term: "Set batter", meaning: "A batter who has settled in and is judging the pitch and bowlers well." },
  { match: /struggling/gi, plain: "finding it difficult" },
  { match: /mid-?wicket/gi, plain: "the fielding area on the leg side, in front of square", term: "Mid-wicket", meaning: "A fielding position on the leg side, roughly between the batter and square." },
  { match: /cover drive/gi, plain: "a stylish shot hit along the ground to the off side", term: "Cover drive", meaning: "A front-foot drive through the off side." },
  { match: /deep (square|point|cover)/gi, plain: "near the boundary on the side", term: "Deep fielder", meaning: "A fielder placed near the boundary to stop fours and sixes." },
];
