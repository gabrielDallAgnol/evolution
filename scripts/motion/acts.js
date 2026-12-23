// The stretch in the game is made from this. Written from what a stretch is, not yet from measurements; docs/acts.md is not written yet.
// His own small acts, written as curves in time and not as whole poses: each part of him has its own keys, so that the
// hips can start before the chest, the chest before the arms and the hands last (docs/acts.md). Read by
// scripts/runs/author-acts.js. Every number is what a part does over the way he stands, in degrees; nothing is in
// centimetres but the hips' lean over a foot, so the same act can be asked of a body of any size.
//
// A channel is [[seconds, value], ...]. Before its first key and after its last it holds. Channels:
//   lean side twist curl sideCurl      the trunk: forward, to his left, turned to his left; the back alone
//   nod tilt turn                      the head: down, to his left, turned to his left
//   weight                             where his weight is: -1 over the right foot, 0 between, 1 over the left
//   dip                                how far he sinks at the knees (cm)
//   heelL heelR                        a heel raised
//   shrugL shrugR, foreL foreR         a shoulder lifted; brought forward
//   armL armR    [out, ahead, bend]    the upper arm raised out to the side and ahead (degrees), the elbow's bend
//   swivelL/R                          the elbow turned up and out about the line from shoulder to wrist
//   rollL rollR  flexL flexR           the palm turned over (up is negative), the hand bent toward its palm
//   fistL fistR                        0 the hand as it hangs, 1 closed, -1 spread and straight
// In an arm's keys `null` is as he stands.
export const ACTS = {
  stretch: {
    seconds: 6.4,
    cap: 0.8,
    // A breath in first, the weight settling back; the arms float up ahead of him and over, the chest opening after
    // them; he goes up onto his toes at the top with the last of the breath, leans into one side and then the other,
    // and lets go: the arms fall out to the sides, the chest drops, the shoulders roll and settle.
    lean: [[0, 0], [0.5, 3], [1.7, -5], [2.3, -7], [4.1, -6], [4.9, 5], [5.6, 1], [6.3, 0]],
    curl: [[0, 0], [0.55, 6], [1.7, -8], [2.4, -13], [3.4, -9], [4.2, -11], [5.0, 9], [5.7, 2], [6.3, 0]],
    sideCurl: [[2.1, 0], [2.85, 13], [3.1, 13], [3.85, -12], [4.1, -12], [4.7, 0]],
    twist: [[0.4, 0], [1.6, 3], [2.85, -4], [3.9, 4], [4.8, 0]],
    nod: [[0, 0], [0.6, 9], [1.9, -14], [2.4, -20], [3.0, -12], [4.1, -14], [5.1, 16], [5.8, 4], [6.3, 0]],
    tilt: [[2.2, 0], [2.95, 9], [3.2, 9], [3.95, -8], [4.2, -8], [4.9, 0]],
    turn: [[2.2, 0], [3.0, -7], [4.0, 7], [4.9, 0]],
    weight: [[0, 0], [0.8, -0.1], [2.2, 0], [2.85, -0.45], [3.1, -0.45], [3.85, 0.45], [4.1, 0.4], [5.0, -0.2], [5.9, 0]],
    dip: [[0, 0], [0.5, 1.5], [1.5, 0], [4.4, 0], [5.0, 2.2], [5.8, 0]],
    heelL: [[1.5, 0], [2.2, 20], [2.5, 21], [3.0, 5], [3.4, 0]],
    heelR: [[1.55, 0], [2.25, 20], [2.55, 21], [3.0, 0]],
    shrugL: [[0.9, 0], [2.1, 16], [4.2, 15], [4.9, -3], [5.4, 5], [6.1, 0]],
    shrugR: [[0.95, 0], [2.15, 16], [4.2, 15], [4.95, -3], [5.45, 5], [6.1, 0]],
    armL: [[0.35, null], [1.0, [10, 62, 42]], [1.55, [12, 118, 40]], [2.25, [16, 158, 14]], [4.15, [18, 158, 12]], [4.65, [92, 72, 14]], [5.2, [34, -2, 16]], [5.75, [9, 6, 24]], [6.35, null]],
    armR: [[0.42, null], [1.07, [10, 62, 42]], [1.62, [12, 118, 40]], [2.3, [16, 158, 14]], [4.22, [18, 158, 12]], [4.72, [92, 72, 14]], [5.27, [34, -2, 16]], [5.82, [9, 6, 24]], [6.38, null]],
    flexL: [[1.2, 0], [2.3, -30], [4.2, -30], [4.9, 18], [5.6, 0]],
    flexR: [[1.25, 0], [2.35, -30], [4.25, -30], [4.95, 18], [5.65, 0]],
    fistL: [[0.4, 0], [1.2, 0.5], [2.3, -0.8], [4.3, -0.9], [5.1, 0.15], [5.8, 0]],
    fistR: [[0.45, 0], [1.25, 0.5], [2.35, -0.8], [4.35, -0.9], [5.15, 0.15], [5.85, 0]],
  },
};
