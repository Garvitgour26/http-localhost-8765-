// Gemini API integration:
// 1) Multimodal 30-Day Study Plan Parser (PDF / Image / Excel text)
// 2) Live RBSE & NCERT Academic Updates via Google Search Grounding
// 3) Class 12 RBSE English/Hindi Medium AI Study Assistant & Quiz Generator
// 4) Custom AI Prompt & Personal Insights Dashboard (with file attachments)
// 5) Official RBSE/NCERT Subject Syllabus Fetcher & Verifier (Google Search Grounding)

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function requireApiKey(state) {
  const key = state?.settings?.geminiApiKey?.trim();
  if (!key) {
    throw new Error('Gemini API key is not configured. Open Profile & Settings to add your key.');
  }
  return key;
}

function getModel(state) {
  return state?.settings?.geminiModel || 'gemini-2.5-flash';
}

async function callGemini(state, body) {
  const key = requireApiKey(state);
  const model = getModel(state);
  const url = `${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Gemini API HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

function extractText(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.map((p) => p.text || '').join('\n').trim();
}

function extractJsonBlock(text) {
  const fenced = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/```\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf('{');
  const arrStart = raw.indexOf('[');
  let slice = raw;
  if (start !== -1 && (arrStart === -1 || start < arrStart)) {
    slice = raw.slice(start, raw.lastIndexOf('}') + 1);
  } else if (arrStart !== -1) {
    slice = raw.slice(arrStart, raw.lastIndexOf(']') + 1);
  }
  return JSON.parse(slice);
}

/**
 * Parse an uploaded 30-day study plan (image, PDF, or extracted Excel/text) using Gemini Vision/Document AI.
 */
export async function parseStudyPlanWithAI(state, { fileBase64, mimeType, extractedText, subjects }) {
  const subjectNames = subjects.map((s) => s.name).join(', ');
  const prompt = `You are parsing a student's RBSE study plan.
Student's subjects: ${subjectNames}.

Read the provided ${fileBase64 ? 'document/image (which may be handwritten or printed)' : 'study plan text'} carefully.
Extract EVERY day and EVERY study target into strict JSON with this structure:
{
  "planTitle": "string (short descriptive title)",
  "targets": [
    {
      "dayNumber": number (1 to 30; if dates are given without day numbers, map consecutively starting at 1),
      "subjectName": "string (match closest from student's subjects: ${subjectNames})",
      "chapterRef": "string (e.g., Chapter 1, Ch 2, Book 1 Ch 3, or empty if general)",
      "title": "string (concise actionable study target)",
      "notes": "string (optional extra detail from the plan)"
    }
  ]
}

Rules:
- Preserve all subjects and chapters for each day.
- Do NOT invent tasks that are not in the input.
- Return ONLY valid JSON.`;

  const parts = [{ text: prompt }];
  if (fileBase64 && mimeType) {
    parts.push({ inline_data: { mime_type: mimeType, data: fileBase64 } });
  }
  if (extractedText) {
    parts.push({ text: `\nExtracted document content:\n${extractedText.slice(0, 30000)}` });
  }

  const data = await callGemini(state, {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
  });

  const parsed = extractJsonBlock(extractText(data));
  if (!Array.isArray(parsed?.targets)) {
    throw new Error('AI response did not contain a valid targets array.');
  }
  return parsed;
}

/**
 * Custom AI Prompt Engine (Section 15):
 * Analyzes ONLY the active student's actual data + attached documents and returns structured dashboard JSON.
 */
export async function runCustomAIPrompt(state, { prompt, attachments = [], analytics }) {
  const p = state.profile;
  const completedChapters = state.chapters
    .filter((c) => c.status === 'Completed')
    .map((c) => {
      const sn = state.subjects.find((s) => s.id === c.subjectId)?.name || '';
      return `${sn} - ${c.bookName} Ch ${c.chapterNumber}: ${c.chapterName}`;
    });
  const pendingChapters = state.chapters
    .filter((c) => c.status !== 'Completed')
    .map((c) => {
      const sn = state.subjects.find((s) => s.id === c.subjectId)?.name || '';
      return `${sn} - ${c.bookName} Ch ${c.chapterNumber}: ${c.chapterName} [${c.status}]`;
    });
  const weakList = analytics.chaptersNeedingRevision.map((r) => {
    const sn = state.subjects.find((s) => s.id === r.chapter.subjectId)?.name || '';
    return `${sn} Ch ${r.chapter.chapterNumber}: ${r.chapter.chapterName} (${r.reasons.join(', ')})`;
  });

  const dataContext = `
ACTIVE STUDENT PROFILE (ONLY analyze this student's data):
- Name: ${p.studentName || 'Student'}
- Class: ${p.className}, Board: ${p.board}, Medium: ${p.medium}, Stream: ${p.stream}, Session: ${p.session}
- Subjects: ${state.subjects.map((s) => s.name).join(', ')}

ACTUAL RECORDED PROGRESS (Last Updated: ${analytics.lastUpdatedAt}):
- Overall Syllabus Completion (Explicitly Marked Completed): ${analytics.overallCompletionPct}% (${analytics.completedChapters}/${analytics.totalChapters} chapters)
- Topic-Weighted Progress: ${analytics.topicCompletionPct}% (${analytics.completedTopicsSum}/${analytics.totalTopicsSum} topics)
- Subject Breakdown: ${analytics.subjectStats.map((s) => `${s.subject.name}: ${s.pct}% (${s.completed}/${s.total})`).join(' | ')}
- Revision Completion (R1–R4): ${analytics.revisionCompletionPct}% (R1:${analytics.revCounts.r1}, R2:${analytics.revCounts.r2}, R3:${analytics.revCounts.r3}, R4:${analytics.revCounts.r4})
- Daily Target Completion Today: ${analytics.dailyTargetCompletionPct}% (${analytics.combinedDailyDone}/${analytics.combinedDailyTotal})
- Study Hours: Today ${analytics.todayActualHours}h/${analytics.todayPlannedHours}h | This Week ${analytics.weeklyHours}h | Previous Week ${analytics.prevWeekHours}h | 30-Day ${analytics.monthlyHours}h | Streak ${analytics.streak}d
- Average Test Score: ${analytics.avgTestScore !== null ? `${analytics.avgTestScore}% (${analytics.completedTestsCount} tests)` : 'No completed tests yet'}

COMPLETED CHAPTERS (${completedChapters.length}):
${completedChapters.slice(0, 60).join('\n') || 'None explicitly marked completed yet.'}

PENDING CHAPTERS (${pendingChapters.length}):
${pendingChapters.slice(0, 80).join('\n') || 'None entered yet.'}

WEAK / REVISION-DUE CHAPTERS:
${weakList.slice(0, 30).join('\n') || 'None flagged.'}
`;

  const instruction = `You are a personal RBSE ${p.className} (${p.medium} Medium, ${p.stream}) AI Study Analyst.
Answer the student's custom prompt accurately using ONLY their actual recorded data above and any attached study files.

CRITICAL ACCURACY RULES:
- Never claim a chapter is completed unless it appears in COMPLETED CHAPTERS above.
- Clearly distinguish actual recorded metrics from AI-generated estimates or study suggestions.
- Return strictly valid JSON with this exact structure:
{
  "analysis": "string (clear detailed answer to the student's prompt; can use markdown bullets)",
  "importantFindings": ["string", ...],
  "recommendedActions": ["string", ...],
  "completedTopics": ["string", ...],
  "pendingTopics": ["string", ...],
  "weakAreas": ["string", ...],
  "suggestedNextTargets": [
    { "subjectName": "string", "title": "string" }
  ]
}

STUDENT PROMPT:
${prompt}`;

  const parts = [{ text: `${dataContext}\n\n${instruction}` }];

  for (const att of attachments) {
    if (att.base64 && att.mimeType) {
      parts.push({ inline_data: { mime_type: att.mimeType, data: att.base64 } });
    }
    if (att.extractedText) {
      parts.push({ text: `\nAttached File (${att.name}):\n${att.extractedText.slice(0, 20000)}` });
    }
  }

  const data = await callGemini(state, {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.25,
      responseMimeType: 'application/json',
    },
  });

  const parsed = extractJsonBlock(extractText(data));
  return {
    analysis: parsed.analysis || '',
    importantFindings: Array.isArray(parsed.importantFindings) ? parsed.importantFindings : [],
    recommendedActions: Array.isArray(parsed.recommendedActions) ? parsed.recommendedActions : [],
    completedTopics: Array.isArray(parsed.completedTopics) ? parsed.completedTopics : [],
    pendingTopics: Array.isArray(parsed.pendingTopics) ? parsed.pendingTopics : [],
    weakAreas: Array.isArray(parsed.weakAreas) ? parsed.weakAreas : [],
    suggestedNextTargets: Array.isArray(parsed.suggestedNextTargets) ? parsed.suggestedNextTargets : [],
  };
}

/**
 * Official RBSE & NCERT Syllabus Fetcher & Verifier (Section 16):
 * Uses Google Search Grounding prioritizing rajeduboard.rajasthan.gov.in and ncert.nic.in.
 * NEVER fabricates chapters: returns "Verification Pending" if official details cannot be verified.
 */
export async function fetchOfficialSubjectSyllabusAI(state, { subjectName, className, medium, stream, session }) {
  const prompt = `Search official Rajasthan Board (rajeduboard.rajasthan.gov.in) and NCERT (ncert.nic.in) websites for the official ${session} syllabus of:
- Board: RBSE (Board of Secondary Education, Rajasthan)
- Class: ${className}
- Stream: ${stream}
- Medium: ${medium}
- Subject: ${subjectName}

STRICT VERIFICATION RULES:
1. Prioritize official RBSE syllabus documents on rajeduboard.rajasthan.gov.in over general websites.
2. Use NCERT official textbooks (ncert.nic.in) as supporting book/chapter references, noting if RBSE differs.
3. ONLY include books and chapters that you actually verified from official search results.
4. If the official chapter list for this exact subject/class/session cannot be confidently verified from search results, set "verificationStatus" to "Verification Pending" and leave "books" empty ([]). NEVER invent fake chapters.

Return strictly valid JSON:
{
  "officialSubjectName": "string",
  "verificationStatus": "Verified" | "Partial (NCERT Reference)" | "Verification Pending",
  "officialSourceUrl": "string (real URL from rajeduboard.rajasthan.gov.in or ncert.nic.in)",
  "ncertReferenceUrl": "string (real URL from ncert.nic.in or empty)",
  "session": "${session}",
  "examPattern": "string (marking scheme / theory + practical marks if officially found, else empty)",
  "practicalSyllabus": "string (if applicable and found, else empty)",
  "deletedChapters": ["string", ...],
  "books": [
    {
      "bookName": "string",
      "chapters": [
        {
          "chapterNumber": "string",
          "chapterName": "string",
          "totalTopics": number,
          "importantTopics": "string"
        }
      ]
    }
  ]
}`;

  const data = await callGemini(state, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.1 },
  });

  const groundingChunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const urls = groundingChunks.map((c) => c.web?.uri).filter(Boolean);
  const text = extractText(data);

  let parsed = null;
  try {
    parsed = extractJsonBlock(text);
  } catch {
    parsed = {
      officialSubjectName: subjectName,
      verificationStatus: 'Verification Pending',
      officialSourceUrl: urls[0] || 'https://rajeduboard.rajasthan.gov.in/',
      ncertReferenceUrl: urls.find((u) => u.includes('ncert.nic.in')) || 'https://ncert.nic.in/',
      session,
      examPattern: '',
      practicalSyllabus: '',
      deletedChapters: [],
      books: [],
    };
  }

  return {
    officialSubjectName: parsed.officialSubjectName || subjectName,
    verificationStatus: parsed.verificationStatus || 'Verification Pending',
    officialSourceUrl: parsed.officialSourceUrl || urls[0] || 'https://rajeduboard.rajasthan.gov.in/',
    ncertReferenceUrl: parsed.ncertReferenceUrl || urls.find((u) => u.includes('ncert.nic.in')) || '',
    session: parsed.session || session,
    examPattern: parsed.examPattern || '',
    practicalSyllabus: parsed.practicalSyllabus || '',
    deletedChapters: Array.isArray(parsed.deletedChapters) ? parsed.deletedChapters : [],
    books: Array.isArray(parsed.books) ? parsed.books : [],
    groundingUrls: urls,
  };
}

/**
 * Parse an uploaded official RBSE Syllabus PDF directly into structured books/chapters for a subject.
 */
export async function parseOfficialSyllabusPdfAI(state, { fileBase64, mimeType, extractedText, subjectName }) {
  const prompt = `Extract the official RBSE Class 12 syllabus structure for "${subjectName}" from the attached official syllabus document.
Return strictly valid JSON:
{
  "examPattern": "string (marks/blueprint summary if present)",
  "practicalSyllabus": "string (practical details if present)",
  "deletedChapters": ["string"],
  "books": [
    {
      "bookName": "string",
      "chapters": [
        { "chapterNumber": "string", "chapterName": "string", "totalTopics": number, "importantTopics": "string" }
      ]
    }
  ]
}
Only extract chapters actually present in the document.`;

  const parts = [{ text: prompt }];
  if (fileBase64 && mimeType) parts.push({ inline_data: { mime_type: mimeType, data: fileBase64 } });
  if (extractedText) parts.push({ text: `\nDocument text:\n${extractedText.slice(0, 30000)}` });

  const data = await callGemini(state, {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
  });
  return extractJsonBlock(extractText(data));
}

/**
 * Fetch real, verified RBSE & NCERT updates using Gemini Google Search Grounding.
 */
export async function fetchVerifiedAcademicUpdatesAI(state) {
  const subjectList = state.subjects.map((s) => s.name).join(', ');
  const p = state.profile;
  const prompt = `Search official Rajasthan Board (RBSE, rajeduboard.rajasthan.gov.in) and NCERT (ncert.nic.in) sources for verified, real academic updates relevant to Class ${p.className} RBSE (${p.medium} Medium, ${p.stream}) students for session ${p.session}.

Focus on:
1. Latest RBSE Class ${p.className} syllabus ${p.session} updates or deleted/added chapters
2. NCERT textbook rationalisation or changes for (${subjectList})
3. RBSE Class ${p.className} model papers, official sample papers, blueprints, marking schemes
4. Practical examination updates and board exam notifications

CRITICAL RULES:
- Use Google Search to verify every single item.
- ONLY report real updates you actually found in search results. Never invent fake updates.
- Prioritize official URLs (rajeduboard.rajasthan.gov.in, ncert.nic.in).
- Return strictly valid JSON:
{
  "updates": [
    {
      "title": "string",
      "publicationDate": "string (exact date from source or 'Not specified')",
      "sourceName": "string",
      "sourceUrl": "string (real URL from search results)",
      "category": "Syllabus" | "NCERT" | "Model Paper" | "Exam Pattern" | "Practical" | "Notification",
      "summary": "string (2-3 crisp sentences)",
      "affectsSyllabus": true | false,
      "affectedSubjects": ["Geography"]
    }
  ]
}`;

  const data = await callGemini(state, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.1 },
  });

  const text = extractText(data);
  const groundingChunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const groundingUrls = groundingChunks
    .map((c) => ({ title: c.web?.title || '', uri: c.web?.uri || '' }))
    .filter((u) => u.uri);

  let parsed = { updates: [] };
  try {
    parsed = extractJsonBlock(text);
  } catch {
    parsed = {
      updates: groundingUrls.slice(0, 6).map((g) => ({
        title: g.title || 'Official Academic Resource',
        publicationDate: 'Verify on page',
        sourceName: g.uri.includes('ncert.nic.in') ? 'NCERT' : g.uri.includes('rajeduboard') ? 'RBSE' : 'Web Search',
        sourceUrl: g.uri,
        category: 'Notification',
        summary: text.slice(0, 260),
        affectsSyllabus: false,
        affectedSubjects: [],
      })),
    };
  }

  return {
    updates: Array.isArray(parsed.updates) ? parsed.updates : [],
    groundingUrls,
  };
}

/**
 * Context-aware RBSE AI Study Assistant
 */
export async function askStudyAssistantAI(state, {
  userMessage,
  mode = 'whatsapp',
  subjectName = '',
  chapter = null,
  contextSummary = '',
  chatHistory = [],
}) {
  const p = state.profile;
  const modeInstructions = {
    whatsapp: 'Explain in super-clear, friendly WhatsApp-style English: short paragraphs, easy everyday examples, clear bullet points, and a quick 3-line recap at the end. Keep accuracy 100% aligned to NCERT & RBSE.',
    concepts: 'Explain the core concept thoroughly with real-world and NCERT textbook examples, definitions, and key terms for RBSE board exams.',
    notes: 'Create crisp, high-yield short revision notes with headings, bullet points, keywords to underline in board exams, and memory hooks.',
    questions: 'Provide high-probability RBSE Board Exam questions grouped by Very Short (1 mark), Short (2 marks), and Long Answer (3-4 marks) with key answer points.',
    mcq: 'Generate 5 high-quality RBSE exam-level MCQs with 4 options each, the correct answer, and a 1-line NCERT explanation.',
    marking: 'Write the model answer formatted strictly according to the RBSE Board Marking Scheme (step-wise points, intro, main headings, map/diagram tip if applicable, and conclusion).',
    recommend: 'Analyze ONLY this student\'s syllabus progress, difficult chapters, revision status, test scores, and study plan summary provided below. Identify weak areas and give a concrete, prioritized study plan for today and the next 3 days to aim for 85%+ marks.',
  };

  const systemPrompt = `You are an expert RBSE (Rajasthan Board) Class ${p.className} (${p.medium} Medium, ${p.stream}) Tutor helping ${p.studentName || 'the student'} score 85%+ in ${p.session}.
Subjects: ${state.subjects.map((s) => s.name).join(', ')}.
Always prioritize official NCERT textbooks and RBSE marking schemes.
Selected Subject: ${subjectName || 'All Subjects'}.
${chapter ? `Selected Chapter: Book "${chapter.bookName}", Ch ${chapter.chapterNumber}: "${chapter.chapterName}" (Status: ${chapter.status}, Topics: ${chapter.totalTopics}, Important Questions: ${chapter.importantQuestions || 'None listed'}).` : ''}
Student Progress Snapshot:
${contextSummary}

Response Style Instruction (${mode}):
${modeInstructions[mode] || modeInstructions.whatsapp}`;

  const contents = [];
  for (const msg of chatHistory.slice(-6)) {
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    });
  }
  contents.push({ role: 'user', parts: [{ text: userMessage }] });

  const data = await callGemini(state, {
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents,
    generationConfig: { temperature: 0.4 },
  });

  return extractText(data);
}

/**
 * Generate structured interactive practice test questions (MCQ / Short / Long / PYQ)
 */
export async function generatePracticeTestAI(state, { subjectName, chapterName, testType, count = 5 }) {
  const p = state.profile;
  const prompt = `Create ${count} Class ${p.className} RBSE (${p.medium} Medium) practice questions for:
Subject: ${subjectName}
Chapter/Scope: ${chapterName || 'Full Subject'}
Test Type: ${testType}

Prioritize NCERT & RBSE board exam pattern.
Return strictly valid JSON:
{
  "title": "string",
  "questions": [
    {
      "id": "q1",
      "kind": "mcq" | "subjective",
      "marks": number,
      "question": "string",
      "options": ["A...", "B...", "C...", "D..."],
      "correctIndex": 0,
      "modelAnswer": "string (RBSE marking scheme key points)",
      "explanation": "string"
    }
  ]
}`;

  const data = await callGemini(state, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
  });

  const parsed = extractJsonBlock(extractText(data));
  if (!Array.isArray(parsed?.questions)) {
    throw new Error('Could not generate test questions.');
  }
  return parsed;
}
