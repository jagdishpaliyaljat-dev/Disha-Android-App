import { parseRawMcqText } from '../questionParser';
import { MCQ_TEST_SAMPLES } from './mcqParserTestSamples';
import { MATH_FIXTURES } from './mcqMathTestSamples';
import { MCQ_PHYSICS_TEST_SAMPLES } from './mcqPhysicsTestSamples';
import { MCQ_CHEMISTRY_TEST_SAMPLES } from './mcqChemistryTestSamples';


let totalPassed = 0;
let totalFailed = 0;


MCQ_TEST_SAMPLES.forEach((sample) => {
  const res = parseRawMcqText(sample.rawText);
  if (res.questions.length === 0) {
    totalFailed++;
    return;
  }
  const q = res.questions[0];
  const typeMatch = q.type === sample.expectedType;
  const ansMatch = q.correctIndex === sample.expectedCorrectIndex;
  const customVerify = sample.verifyFn ? sample.verifyFn(q) : true;

  if (typeMatch && ansMatch && customVerify) {
    totalPassed++;
  } else {
    totalFailed++;
  }
});


MATH_FIXTURES.forEach((sample) => {
  const res = parseRawMcqText(sample.rawText);
  const count = res.questions.length;

  if (count === 0) {
    totalFailed++;
    return;
  }

  const q = res.questions[0];
  const optCount = q.options.length;
  const ansMatch = q.correctIndex === sample.expectedCorrectIndex;
  const mathTypeMatch = q.meta?.mathType === sample.mathType;

  if (optCount === 4 && ansMatch && mathTypeMatch) {
    totalPassed++;
  } else {
    totalFailed++;
  }
});


MCQ_PHYSICS_TEST_SAMPLES.forEach((sample) => {
  const res = parseRawMcqText(sample.rawText);
  const count = res.questions.length;

  if (count === 0) {
    totalFailed++;
    return;
  }

  const q = res.questions[0];
  const optCount = q.options.length;
  const ansMatch = q.correctIndex === sample.correctIndex;
  const topicMatch = q.meta?.physicsTopic === sample.physicsTopic;

  if (optCount === 4 && ansMatch && topicMatch) {
    totalPassed++;
  } else {
    totalFailed++;
  }
});


MCQ_CHEMISTRY_TEST_SAMPLES.forEach((sample) => {
  const res = parseRawMcqText(sample.rawText);
  const count = res.questions.length;

  if (count === 0) {
    totalFailed++;
    return;
  }

  const q = res.questions[0];
  const optCount = q.options.length;
  const ansMatch = q.correctIndex === sample.correctIndex;
  const hasFormula = Boolean(q.meta?.hasFormula);
  const chemTopicMatch = q.meta?.chemTopic === sample.chemTopic;
  const mathTypeMatch = q.meta?.mathType === 'chemistry';

  const formulaMatch = hasFormula === sample.hasFormula;
  const isPass = optCount === 4 && ansMatch && chemTopicMatch && mathTypeMatch && formulaMatch;

  if (isPass) {
    totalPassed++;
  } else {
    let failReason = "";
    if (optCount !== 4) failReason += `opts=${optCount} `;
    if (!ansMatch) failReason += `ans=${q.correctIndex}(exp=${sample.correctIndex}) `;
    if (!mathTypeMatch) failReason += `type=${q.meta?.mathType} `;
    if (!chemTopicMatch) failReason += `topic=${q.meta?.chemTopic}(exp=${sample.chemTopic}) `;
    if (!formulaMatch) failReason += `formula=${hasFormula} `;
    
    totalFailed++;
  }
});


if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
