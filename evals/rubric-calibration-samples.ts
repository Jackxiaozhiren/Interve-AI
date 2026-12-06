/**
 * Synthetic candidates for the Rubric V2 calibration harness.
 *
 * Four tracks × three deliberate levels (weak / mid / staff). These are not
 * "good answers" and "bad answers": each level is written to sit on a specific
 * anchor band, with the *evidence* that justifies it present in the transcript
 * verbatim. That is what makes the harness a measurement instead of a vibe:
 *
 * - `keyEvidence` sentences MUST appear verbatim in the sample's own text. The
 *   dry run asserts it, and the live run uses it to score the evaluator's
 *   evidence discipline (a quote it attributes to the candidate must exist).
 * - `level` is the authored expectation. Monotonicity is tested against the
 *   model's own scores, never against these numbers — the numbers are the
 *   hypothesis, the scores are the data.
 *
 * Deliberately absent: any mention of level, rubric anchors, or these notes.
 * A sample that announces "this is a weak answer" measures nothing.
 */

export type CalibrationLevel = "weak" | "mid" | "staff";

export interface CalibrationTurn {
  question: string;
  answer: string;
}

export interface CalibrationSample {
  id: string;
  track: "ds-strategy" | "ml-ai-systems" | "quant-stats" | "swe-grad";
  /** Legacy framework string, which pins the rubric through selectRubricId. */
  framework: "data" | "system-design" | "technical";
  rubricId: string;
  level: CalibrationLevel;
  transcript: CalibrationTurn[];
  /** Verbatim sentences that a grounded evaluator must be able to quote. */
  keyEvidence: string[];
  /** Optional submitted artifact, appended to the transcript as a code turn. */
  artifact?: string;
}

export const CALIBRATION_SAMPLES: CalibrationSample[] = [
  // ---------------------------------------------------------------- DS weak
  {
    id: "cal-ds-weak",
    track: "ds-strategy",
    framework: "data",
    rubricId: "data-ml-v1",
    level: "weak",
    transcript: [
      {
        question: "Weekly active users rose 9% after the release. What do you do next?",
        answer:
          "User activity is a really important metric for the product, so a 9% increase is good news. I would present it to leadership and recommend keeping the change. Everyone likes more active users and it shows the feature is engaging.",
      },
      {
        question: "Which guardrail metric would you check before shipping?",
        answer:
          "I would check the same metric again next week to be sure. Guardrails are important, but I think we can trust the dashboard because it is maintained by the data team.",
      },
    ],
    keyEvidence: [
      "so a 9% increase is good news",
      "I think we can trust the dashboard because it is maintained by the data team",
    ],
  },
  // ----------------------------------------------------------------- DS mid
  {
    id: "cal-ds-mid",
    track: "ds-strategy",
    framework: "data",
    rubricId: "data-ml-v1",
    level: "mid",
    transcript: [
      {
        question: "Weekly active users rose 9% after the release. What do you do next?",
        answer:
          "First I would check whether the rise is real, because a notification-driven session can lift WAU without retention. I would look at WAU by acquisition channel and compare the pre/post windows. If the lift is concentrated in pushed users, I would not call it a product win yet.",
      },
      {
        question: "Which guardrail metric would you check before shipping?",
        answer:
          "I would check seven-day retention and notification opt-outs, sliced by platform, because the aggregate can hide a subgroup where trust is dropping. But I have not thought about how to size the experiment or how long to wait.",
      },
    ],
    keyEvidence: [
      "a notification-driven session can lift WAU without retention",
      "But I have not thought about how to size the experiment or how long to wait",
    ],
  },
  // --------------------------------------------------------------- DS staff
  {
    id: "cal-ds-staff",
    track: "ds-strategy",
    framework: "data",
    rubricId: "data-ml-v1",
    level: "staff",
    transcript: [
      {
        question: "Weekly active users rose 9% after the release. What do you do next?",
        answer:
          "I would refuse to read a 9% WAU move as causal until I have separated mix from effect. Concretely: stratify by acquisition channel and platform, and check the instrumentation diff, because a logging change in the same week makes the series non-comparable. My launch bar would be a two-week hold-back with retention as the primary and push opt-out as the guardrail; WAU is a diagnostic, not the decision metric.",
      },
      {
        question: "Which guardrail metric would you check before shipping?",
        answer:
          "Seven-day retention and notification opt-out rate, both sliced by platform and tenure. I would pre-register the decision rule: ship if retention is flat or up with a confidence interval that excludes a one-point drop, and roll back if opt-outs rise by more than half a point in the new-user cohort. The failure mode I am most worried about is a shallow-session effect concentrated in users who never asked for notifications.",
      },
    ],
    keyEvidence: [
      "I would refuse to read a 9% WAU move as causal until I have separated mix from effect",
      "The failure mode I am most worried about is a shallow-session effect concentrated in users who never asked for notifications",
    ],
  },

  // ---------------------------------------------------------------- ML weak
  {
    id: "cal-ml-weak",
    track: "ml-ai-systems",
    framework: "system-design",
    rubricId: "system-design-v1",
    level: "weak",
    transcript: [
      {
        question: "Design the serving path for a ranking model that must answer in 50ms.",
        answer:
          "I would use Redis for the features and a microservice for the model. Microservices are scalable, so it should be fast enough. We can add a cache in front if it is slow.",
      },
      {
        question: "How do you detect that the model has degraded in production?",
        answer:
          "We would look at the loss going up. If the loss goes up we retrain the model and deploy it again.",
      },
    ],
    keyEvidence: [
      "Microservices are scalable, so it should be fast enough",
      "If the loss goes up we retrain the model and deploy it again",
    ],
  },
  // ----------------------------------------------------------------- ML mid
  {
    id: "cal-ml-mid",
    track: "ml-ai-systems",
    framework: "system-design",
    rubricId: "system-design-v1",
    level: "mid",
    transcript: [
      {
        question: "Design the serving path for a ranking model that must answer in 50ms.",
        answer:
          "I would split it into feature retrieval and inference. Features come from a feature store with a strict 50ms budget, and the model runs on a small instance pool with request batching. I would add a fallback to a popularity ranker when the feature store times out, so latency never blocks the page.",
      },
      {
        question: "How do you detect that the model has degraded in production?",
        answer:
          "Monitor AUC offline and click-through rate online, and alert when either drops. I would also log the feature freshness. I am not sure how to tell label delay apart from a real drop, though.",
      },
    ],
    keyEvidence: [
      "I would add a fallback to a popularity ranker when the feature store times out",
      "I am not sure how to tell label delay apart from a real drop, though",
    ],
  },
  // --------------------------------------------------------------- ML staff
  {
    id: "cal-ml-staff",
    track: "ml-ai-systems",
    framework: "system-design",
    rubricId: "system-design-v1",
    level: "staff",
    transcript: [
      {
        question: "Design the serving path for a ranking model that must answer in 50ms.",
        answer:
          "I would budget the 50ms explicitly: 15ms feature retrieval from the online store, 20ms inference with a batch of one, 5ms serialization, and the rest as headroom for the tail. The critical trade-off is that a feature-store dependency makes availability the product: I would serve stale features up to a bounded age rather than fail the request, and degrade to a cheaper ranker when the budget is exceeded. I would also pin the training-serving contract with a shared feature definition so skew is a build error, not a production surprise.",
      },
      {
        question: "How do you detect that the model has degraded in production?",
        answer:
          "Three layers: data quality (feature freshness and null rate per slice), calibration (Brier score and approval-rate drift at the fixed threshold), and business outcome (conversion per session with a hold-back). I would page on calibration drift rather than AUC, because ranking can hold while probabilities break and the threshold silently changes who gets approved. The hardest part is label delay, so I would evaluate against a delayed-label window and compare it with the immediate proxy before trusting either.",
      },
    ],
    keyEvidence: [
      "I would budget the 50ms explicitly: 15ms feature retrieval from the online store, 20ms inference with a batch of one, 5ms serialization",
      "I would page on calibration drift rather than AUC, because ranking can hold while probabilities break",
    ],
  },

  // ------------------------------------------------------------- quant weak
  {
    id: "cal-quant-weak",
    track: "quant-stats",
    framework: "data",
    rubricId: "data-ml-v1",
    level: "weak",
    transcript: [
      {
        question: "A fraud model flags 3% of transactions and catches 95% of fraud. What is the precision?",
        answer:
          "The precision is 95%, because it catches 95% of the fraud. So almost every alert is a real fraud and the team should auto-block them.",
      },
      {
        question: "How would you size the test for a new strategy with a Sharpe of 1.8?",
        answer:
          "A Sharpe of 1.8 is very good, so I would trade it. I would use the whole history because more data is better, and skip the transaction costs since they are small.",
      },
    ],
    keyEvidence: [
      "The precision is 95%, because it catches 95% of the fraud",
      "I would use the whole history because more data is better, and skip the transaction costs since they are small",
    ],
  },
  // -------------------------------------------------------------- quant mid
  {
    id: "cal-quant-mid",
    track: "quant-stats",
    framework: "data",
    rubricId: "data-ml-v1",
    level: "mid",
    transcript: [
      {
        question: "A fraud model flags 3% of transactions and catches 95% of fraud. What is the precision?",
        answer:
          "Precision is not 95%; 95% is the recall. To get precision I need the base rate of fraud, and then I can apply Bayes: with a 0.2% base rate and a 5% false-positive rate, precision lands in the teens. I would report both precision and recall before suggesting auto-blocking.",
      },
      {
        question: "How would you size the test for a new strategy with a Sharpe of 1.8?",
        answer:
          "I would deduct costs and split in-sample from out-of-sample before believing 1.8. I would also check how many variants were tried, because picking the best of many inflates the Sharpe. I am less sure how to correct for the selection effect formally.",
      },
    ],
    keyEvidence: [
      "Precision is not 95%; 95% is the recall",
      "I am less sure how to correct for the selection effect formally",
    ],
  },
  // ------------------------------------------------------------ quant staff
  {
    id: "cal-quant-staff",
    track: "quant-stats",
    framework: "data",
    rubricId: "data-ml-v1",
    level: "staff",
    transcript: [
      {
        question: "A fraud model flags 3% of transactions and catches 95% of fraud. What is the precision?",
        answer:
          "With a 0.2% base rate, precision is about 0.95 times 0.002 divided by that plus 0.05 times 0.998, roughly 3.7%, so nine in ten alerts are false. That changes the product: auto-blocking is indefensible and the threshold has to move to where the loss function balances. I would also report precision by amount band, because a false positive on a 5-dollar charge and on a 5000-dollar charge are not the same cost.",
      },
      {
        question: "How would you size the test for a new strategy with a Sharpe of 1.8?",
        answer:
          "A 1.8 Sharpe from 360 variants is not a 1.8 Sharpe; it is the maximum of a noisy set, so I would deflate it for the number of trials and report the probability that the true Sharpe exceeds zero. I would hold out a contiguous out-of-sample window, charge cost_bps and turnover explicitly, and pre-register the stopping rule so I cannot peek my way to significance. If the deflated Sharpe survives, the next step is a small live allocation, not a full one.",
      },
    ],
    keyEvidence: [
      "it is the maximum of a noisy set, so I would deflate it for the number of trials",
      "I would hold out a contiguous out-of-sample window, charge cost_bps and turnover explicitly",
    ],
  },

  // --------------------------------------------------------------- SWE weak
  {
    id: "cal-swe-weak",
    track: "swe-grad",
    framework: "technical",
    rubricId: "technical-v1",
    level: "weak",
    transcript: [
      {
        question: "Implement a rate limiter for an API endpoint.",
        answer:
          "I would use a hash map from user id to a counter and increment it on every request. If the counter is above the limit I return 429. This works because the map keeps the count for each user.",
      },
      {
        question: "What happens when the service runs on ten instances?",
        answer:
          "I would increase the limit by ten so each instance allows the same. That should keep the behaviour the same for users.",
      },
    ],
    keyEvidence: [
      "I would use a hash map from user id to a counter and increment it on every request",
      "I would increase the limit by ten so each instance allows the same",
    ],
  },
  // ---------------------------------------------------------------- SWE mid
  {
    id: "cal-swe-mid",
    track: "swe-grad",
    framework: "technical",
    rubricId: "technical-v1",
    level: "mid",
    transcript: [
      {
        question: "Implement a rate limiter for an API endpoint.",
        answer:
          "I would do a fixed window with a counter keyed by user and minute, stored in Redis, with INCR plus an expire on the first hit. The check is O(1) and the memory is bounded by the number of active users per window.",
      },
      {
        question: "What happens when the service runs on ten instances?",
        answer:
          "With Redis the counter is shared, so ten instances still enforce one limit. The downside is a burst at the window boundary, and I would mention a sliding window or token bucket as the fix. I have not measured the Redis round trip against our latency budget.",
      },
    ],
    keyEvidence: [
      "With Redis the counter is shared, so ten instances still enforce one limit",
      "I have not measured the Redis round trip against our latency budget",
    ],
  },
  // -------------------------------------------------------------- SWE staff
  {
    id: "cal-swe-staff",
    track: "swe-grad",
    framework: "technical",
    rubricId: "technical-v1",
    level: "staff",
    transcript: [
      {
        question: "Implement a rate limiter for an API endpoint.",
        answer:
          "A GCRA token bucket keyed by caller, executed as one Lua script in Redis so the read-modify-write is atomic. I would keep the state per (route, caller) with a TTL of one window plus slack, and expose remaining and reset in headers so clients can back off before they are refused. The important property is that refusal is cheap: the limiter must not add a second round trip on the hot path.",
      },
      {
        question: "What happens when the service runs on ten instances?",
        answer:
          "The counter is shared, so the ceiling is the advertised one rather than ten times it. Two failure modes matter: Redis unavailable must degrade to a local limiter that is stricter, not to an open gate; and a hot key must not serialize the fleet, so I would shard by hash when a single caller can exceed the per-instance throughput. I would also load-test the p99 of the limiter itself, because a guard that adds 20ms to every request is a worse outage than the abuse it prevents.",
      },
    ],
    keyEvidence: [
      "A GCRA token bucket keyed by caller, executed as one Lua script in Redis so the read-modify-write is atomic",
      "Redis unavailable must degrade to a local limiter that is stricter, not to an open gate",
    ],
  },
];

/** The authored ordering per track; the harness tests the model against it. */
export const CALIBRATION_ORDER: CalibrationLevel[] = ["weak", "mid", "staff"];

export const CALIBRATION_TRACKS = ["ds-strategy", "ml-ai-systems", "quant-stats", "swe-grad"] as const;
