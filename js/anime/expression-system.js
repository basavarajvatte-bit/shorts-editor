// expression-system.js - the twelve expressions, as numbers on top of a pose.
// Pure. An expression changes eyes, brows and mouth, never the character.

export const EXPRESSIONS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'afraid',
  'confused', 'thinking', 'crying', 'laughing', 'determined', 'embarrassed',
  'smiling', 'disgusted', 'worried', 'shy', 'shocked',
  // The villain's faces.
  'extremelyAngry', 'evilSmile', 'threatening', 'suspicious', 'fearless', 'shouting'];

// Each one sets: browTilt (-1 angry to +1 sad), browLift, eyeOpen (1 normal,
// 0.5 wide, 1.3 squint), mouthCurve (-1 frown to +1 smile), mouthOpen,
// blush (0..1) and tears (0..1).
const TABLE = {
  neutral: { browTilt: 0, browLift: 0, eyeOpen: 1, mouthCurve: 0.15, mouthOpen: 0, blush: 0, tears: 0 },
  happy: { browTilt: 0.15, browLift: 2, eyeOpen: 0.85, mouthCurve: 1, mouthOpen: 0.15, blush: 0.35, tears: 0 },
  sad: { browTilt: 0.7, browLift: -1, eyeOpen: 0.9, mouthCurve: -0.7, mouthOpen: 0.05, blush: 0.1, tears: 0 },
  angry: { browTilt: -0.9, browLift: -3, eyeOpen: 1.1, mouthCurve: -0.5, mouthOpen: 0.2, blush: 0.15, tears: 0 },
  surprised: { browTilt: 0.1, browLift: 5, eyeOpen: 0.55, mouthCurve: 0, mouthOpen: 0.55, blush: 0.1, tears: 0 },
  afraid: { browTilt: 0.8, browLift: 3, eyeOpen: 0.5, mouthCurve: -0.4, mouthOpen: 0.35, blush: 0, tears: 0.2 },
  confused: { browTilt: 0.3, browLift: 2, eyeOpen: 0.95, mouthCurve: -0.15, mouthOpen: 0.1, blush: 0.05, tears: 0 },
  thinking: { browTilt: -0.2, browLift: 1, eyeOpen: 1.05, mouthCurve: -0.1, mouthOpen: 0, blush: 0, tears: 0 },
  crying: { browTilt: 0.9, browLift: 0, eyeOpen: 0.8, mouthCurve: -0.8, mouthOpen: 0.4, blush: 0.4, tears: 1 },
  laughing: { browTilt: 0.1, browLift: 3, eyeOpen: 0.4, mouthCurve: 1, mouthOpen: 0.6, blush: 0.5, tears: 0.15 },
  determined: { browTilt: -0.6, browLift: -1, eyeOpen: 1.05, mouthCurve: -0.1, mouthOpen: 0.05, blush: 0, tears: 0 },
  embarrassed: { browTilt: 0.4, browLift: 1, eyeOpen: 0.9, mouthCurve: 0.1, mouthOpen: 0.1, blush: 0.9, tears: 0 },
  smiling: { browTilt: 0.1, browLift: 1, eyeOpen: 0.9, mouthCurve: 0.8, mouthOpen: 0.05, blush: 0.2, tears: 0 },
  disgusted: { browTilt: -0.7, browLift: -2, eyeOpen: 1.15, mouthCurve: -0.6, mouthOpen: 0.15, blush: 0, tears: 0 },
  worried: { browTilt: 0.65, browLift: 2, eyeOpen: 0.95, mouthCurve: -0.45, mouthOpen: 0.1, blush: 0.1, tears: 0 },
  shy: { browTilt: 0.3, browLift: 0, eyeOpen: 0.85, mouthCurve: 0.35, mouthOpen: 0.05, blush: 0.8, tears: 0 },
  shocked: { browTilt: 0, browLift: 6, eyeOpen: 0.45, mouthCurve: -0.2, mouthOpen: 0.7, blush: 0, tears: 0 },
  extremelyangry: { browTilt: -1, browLift: -5, eyeOpen: 1.15, mouthCurve: -0.85, mouthOpen: 0.35, blush: 0.2, tears: 0 },
  evilsmile: { browTilt: -0.5, browLift: -1, eyeOpen: 0.8, mouthCurve: 0.75, mouthOpen: 0.1, blush: 0, tears: 0 },
  threatening: { browTilt: -0.85, browLift: -3, eyeOpen: 0.9, mouthCurve: 0.35, mouthOpen: 0.2, blush: 0, tears: 0 },
  suspicious: { browTilt: -0.4, browLift: 1, eyeOpen: 1.1, mouthCurve: -0.3, mouthOpen: 0.05, blush: 0, tears: 0 },
  fearless: { browTilt: -0.55, browLift: -1, eyeOpen: 1, mouthCurve: 0.05, mouthOpen: 0.02, blush: 0, tears: 0 },
  shouting: { browTilt: -0.7, browLift: -2, eyeOpen: 0.75, mouthCurve: -0.2, mouthOpen: 1, blush: 0.15, tears: 0 },
};

export function isExpression(name) {
  return EXPRESSIONS.includes(String(name || '').toLowerCase());
}

export function expressionNumbers(name) {
  const key = String(name || 'neutral').toLowerCase().replace(/[_-]/g, '');
  return { ...(TABLE[key] || TABLE.neutral) };
}

// The pose for drawing: the animation pose plus the expression on top.
export function applyExpression(pose, expression) {
  const numbers = expressionNumbers(expression);
  return {
    ...pose,
    // The mouth opens for talking, but an expression can hold it open too.
    mouth: Math.max(pose && pose.mouth ? pose.mouth : 0, numbers.mouthOpen),
    // Blinking still wins over the expression.
    blink: pose && pose.blink !== undefined ? pose.blink : 1,
    browTilt: numbers.browTilt,
    browLift: numbers.browLift,
    eyeOpen: numbers.eyeOpen,
    mouthCurve: numbers.mouthCurve,
    blush: numbers.blush,
    tears: numbers.tears,
    expression: String(expression || 'neutral').toLowerCase(),
  };
}

// The plain words for the page.
export function expressionLabel(name) {
  const key = String(name || 'neutral').toLowerCase();
  return key.charAt(0).toUpperCase() + key.slice(1);
}
