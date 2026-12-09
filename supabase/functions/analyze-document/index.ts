import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentConfig,
  type Schema,
} from 'npm:@google/genai@3.6.1';
import { authenticateRequest } from '../_shared/auth.ts';
import { getSupabaseKey } from '../_shared/supabase-keys.ts';
import { validateDocumentRequest } from '../_shared/document-validation.ts';
import { validateDocumentAnalysis, type DocumentAnalysis } from '../_shared/analysis-validation.ts';
import { findAdviceViolations, resolveAnalysisOptions, stripAdvice } from '../_shared/analysis-policy.ts';
import { isLetterLimitError, letterLimitMessage, parseQuota } from '../_shared/plan-limits.ts';
import {
  createRequestId,
  getAllowedOrigins,
  getCorsHeaders,
  isAllowedOrigin,
  jsonResponse,
} from '../_shared/http.ts';
import { reportEdgeError, withErrorReporting } from '../_shared/error-reporting.ts';

class InvalidGeminiResponseError extends Error {
  constructor() {
    super('invalid_gemini_response');
    this.name = 'InvalidGeminiResponseError';
  }
}

const GEMINI_MODELS = {
  flash: 'gemini-4-hydrogen',
  pro: 'gemini-4-neon',
} as const;

const THINKING_LEVELS = {
  standard: ThinkingLevel.MEDIUM,
  detailed: ThinkingLevel.HIGH,
} as const;

// Gemini 4 counts thinking tokens against maxOutputTokens; 65,536 is the
// documented synchronous default, so HIGH thinking never truncates the JSON.
const MAX_OUTPUT_TOKENS = 65_536;

const nullableString = (description: string): Schema => ({
  type: Type.STRING,
  nullable: true,
  description,
});

const stringList = (description: string): Schema => ({
  type: Type.ARRAY,
  items: { type: Type.STRING },
  description,
});

const confidence: Schema = { type: Type.NUMBER, minimum: 0, maximum: 1 };

// Mirrors the OUTPUT FORMAT in buildAnalysisPrompt; validateDocumentAnalysis
// still runs on the parsed result.
const DOCUMENT_ANALYSIS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    documentType: { type: Type.STRING },
    documentSummary: { type: Type.STRING },
    plaintiffName: nullableString('Full legal name of plaintiff/claimant'),
    attorneyName: nullableString('Full name of representing attorney'),
    attorneyFirm: nullableString('Complete law firm name'),
    caseNumber: nullableString('Case/matter number if referenced'),
    courtName: nullableString('Court name if litigation is filed'),
    filingDate: nullableString('YYYY-MM-DD'),
    responseDeadline: nullableString('YYYY-MM-DD'),
    settlementAmount: { type: Type.INTEGER, nullable: true, minimum: 0 },
    violationsCited: stringList('Standards or violations the document cites'),
    urgencyLevel: { type: Type.STRING, format: 'enum', enum: ['critical', 'high', 'medium', 'low'] },
    keyPoints: stringList('4-8 specific facts from the document'),
    recommendedActions: stringList('4-6 practical, non-legal next steps'),
    questionsForAttorney: stringList('3-5 neutral questions for the recipient\'s attorney'),
    additionalResources: stringList('Relevant public resources'),
    confidenceScores: {
      type: Type.OBJECT,
      properties: {
        plaintiffName: confidence,
        attorneyName: confidence,
        attorneyFirm: confidence,
        responseDeadline: confidence,
        settlementAmount: confidence,
        documentType: confidence,
      },
      required: ['plaintiffName', 'attorneyName', 'attorneyFirm', 'responseDeadline', 'settlementAmount', 'documentType'],
    },
    extractedEntities: {
      type: Type.OBJECT,
      properties: {
        persons: stringList('All person names found'),
        organizations: stringList('All organization/company names'),
        dates: stringList('All dates in original format'),
        amounts: stringList('All monetary amounts'),
        legalCitations: stringList('All legal citations, as written'),
      },
      required: ['persons', 'organizations', 'dates', 'amounts', 'legalCitations'],
    },
    legalAnalysis: {
      type: Type.OBJECT,
      properties: {
        claimType: { type: Type.STRING },
        jurisdiction: nullableString('Court or jurisdiction named in the document'),
      },
      required: ['claimType', 'jurisdiction'],
    },
  },
  required: [
    'documentType', 'documentSummary', 'plaintiffName', 'attorneyName', 'attorneyFirm',
    'caseNumber', 'courtName', 'filingDate', 'responseDeadline', 'settlementAmount',
    'violationsCited', 'urgencyLevel', 'keyPoints', 'recommendedActions',
    'questionsForAttorney', 'additionalResources', 'confidenceScores',
    'extractedEntities', 'legalAnalysis',
  ],
  propertyOrdering: [
    'documentType', 'documentSummary', 'plaintiffName', 'attorneyName', 'attorneyFirm',
    'caseNumber', 'courtName', 'filingDate', 'responseDeadline', 'settlementAmount',
    'violationsCited', 'urgencyLevel', 'keyPoints', 'recommendedActions',
    'questionsForAttorney', 'additionalResources', 'confidenceScores',
    'extractedEntities', 'legalAnalysis',
  ],
};

function createErrorResponse(
  message: string,
  status: number,
  headers: HeadersInit,
  errorType?: string,
): Response {
  return new Response(JSON.stringify({ error: message, ...(errorType ? { errorType } : {}) }), {
    status,
    headers,
  });
}

function buildAnalysisPrompt(documentType: string, analysisDepth: 'standard' | 'detailed'): string {
  const basePrompt = `You are a careful document analyst. You help small-business owners understand a legal document they received, usually an ADA website-accessibility demand letter, so they can organize a response with their own attorney. You are not a lawyer and you do not give legal advice.

ANALYSIS INSTRUCTIONS:
1. Carefully read every part of the document
2. Extract ALL relevant facts with high precision: parties, dates, amounts, deadlines, cited standards
3. Describe what the document claims or demands, in plain language, attributed to the sender ("The letter alleges...", "The firm demands...")
4. Provide confidence scores based on clarity of information in the document
5. Focus on accessibility-related matters (ADA, WCAG, Section 508)

RULES (these override everything else):
- Do NOT assess the legal merit, strength or weakness of any claim
- Do NOT suggest legal defenses, arguments, settlement positions or whether to pay, settle or ignore the demand
- Do NOT compare amounts to typical settlements or characterize the sender (for example "serial litigant")
- Do NOT estimate legal risk or likelihood of winning or losing
- Do NOT state or imply that any website is or will become compliant
- Questions of legal strategy belong in "questionsForAttorney", phrased neutrally as questions

OUTPUT FORMAT - Return ONLY valid JSON with this exact structure:
{
  "documentType": "string (Legal Demand Letter, Settlement Offer, Court Filing, Cease and Desist, Legal Notice, Complaint, etc.)",
  "documentSummary": "string (3-4 sentence factual overview: who sent it, what it alleges, what it demands, and by when)",
  "plaintiffName": "string or null (full legal name of plaintiff/claimant)",
  "attorneyName": "string or null (full name of representing attorney)",
  "attorneyFirm": "string or null (complete law firm name)",
  "caseNumber": "string or null (case/matter number if referenced)",
  "courtName": "string or null (court name if litigation is filed)",
  "filingDate": "string or null (date document was filed/sent in YYYY-MM-DD format)",
  "responseDeadline": "string or null (response deadline in YYYY-MM-DD format, calculate from document date if given as 'within X days')",
  "settlementAmount": "number or null (amount demanded as integer, no currency symbols)",
  "violationsCited": ["array of specific standards or violations the document cites (WCAG 2.1 AA 1.1.1, ADA Title III, Section 508, etc.)"],
  "urgencyLevel": "critical|high|medium|low (based on deadline proximity only)",
  "keyPoints": ["array of 4-8 specific facts from the document"],
  "recommendedActions": ["array of 4-6 practical, non-legal next steps with timeframes, such as calendaring the deadline, sharing the letter with an attorney, preserving records, or auditing the pages the letter names"],
  "questionsForAttorney": ["array of 3-5 neutral questions the recipient could ask their own attorney about this document"],
  "additionalResources": ["array of relevant public resources (ADA.gov, W3C WCAG, state bar lawyer referral service, etc.)"],
  "confidenceScores": {
    "plaintiffName": 0.0-1.0,
    "attorneyName": 0.0-1.0,
    "attorneyFirm": 0.0-1.0,
    "responseDeadline": 0.0-1.0,
    "settlementAmount": 0.0-1.0,
    "documentType": 0.0-1.0
  },
  "extractedEntities": {
    "persons": ["all person names found"],
    "organizations": ["all organization/company names"],
    "dates": ["all dates mentioned in original format"],
    "amounts": ["all monetary amounts mentioned"],
    "legalCitations": ["all legal citations, statutes, and case references, as written"]
  },
  "legalAnalysis": {
    "claimType": "string (the kind of claim as the document describes it: ADA Website Accessibility, Physical Accessibility, etc.)",
    "jurisdiction": "string or null (court or jurisdiction named in the document, if any)"
  }
}`;

  const detailedAddition = analysisDepth === 'detailed' ? `

DETAILED ANALYSIS REQUIREMENTS:
- List every claim the document makes, quoting or closely paraphrasing its wording
- Identify every WCAG success criterion the document names, and the pages or features it says are affected
- Record every date, deadline and amount exactly as stated
- Note anything the document asks the recipient to do or provide
- All RULES above still apply: describe, never evaluate` : '';

  return basePrompt + detailedAddition;
}

async function extractTextFromPDF(base64Content: string): Promise<string> {
  try {
    const binaryContent = atob(base64Content);
    const bytes = new Uint8Array(binaryContent.length);
    for (let i = 0; i < binaryContent.length; i++) {
      bytes[i] = binaryContent.charCodeAt(i);
    }

    let extractedText = '';
    const pdfString = new TextDecoder('utf-8', { fatal: false }).decode(bytes);

    const streamMatches = pdfString.matchAll(/stream\s*([\s\S]*?)\s*endstream/gi);
    for (const match of streamMatches) {
      const streamContent = match[1];
      const textMatches = streamContent.matchAll(/\(([^)]+)\)/g);
      for (const textMatch of textMatches) {
        const text = textMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\t/g, '\t')
          .replace(/\\\(/g, '(')
          .replace(/\\\)/g, ')')
          .replace(/\\\\/g, '\\');
        extractedText += text + ' ';
      }
    }

    const tjMatches = pdfString.matchAll(/\[(.*?)\]\s*TJ/gi);
    for (const match of tjMatches) {
      const content = match[1];
      const textParts = content.matchAll(/\(([^)]*)\)/g);
      for (const part of textParts) {
        extractedText += part[1];
      }
      extractedText += ' ';
    }

    extractedText = extractedText
      .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (extractedText.length < 100) {
      console.log('[PDF] Minimal text extracted, PDF may be image-based or encrypted');
      return '';
    }

    console.log(`[PDF] Extracted ${extractedText.length} characters from PDF`);
    return extractedText;
  } catch (error) {
    console.error('[PDF] Error extracting text from PDF:', error);
    return '';
  }
}

async function analyzeWithGemini(
  content: string,
  fileType: string,
  fileName: string,
  modelPreference: 'flash' | 'pro' = 'flash',
  analysisDepth: 'standard' | 'detailed' = 'standard'
): Promise<DocumentAnalysis | null> {
  const geminiApiKey = Deno.env.get('GEMINI_API_KEY');

  if (!geminiApiKey || geminiApiKey === 'your_gemini_api_key_here') {
    console.log('[GEMINI] API key not configured, falling back to regex analysis');
    return null;
  }

  try {
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const selectedModel = GEMINI_MODELS[modelPreference];

    // Gemini 4 ignores temperature/topK/topP, so only thinking depth and
    // structured output are configured.
    const config: GenerateContentConfig = {
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      thinkingConfig: { thinkingLevel: THINKING_LEVELS[analysisDepth] },
      responseMimeType: 'application/json',
      responseSchema: DOCUMENT_ANALYSIS_SCHEMA,
    };

    const prompt = buildAnalysisPrompt(fileType, analysisDepth);
    console.log(`[GEMINI] Using model: ${selectedModel}`);
    console.log(`[GEMINI] Analysis depth: ${analysisDepth} (thinking ${THINKING_LEVELS[analysisDepth]})`);

    const isImage = fileType.startsWith('image/');
    const isPDF = fileType === 'application/pdf';

    const generate = async (promptText: string): Promise<DocumentAnalysis> => {
      let result;

      if (isImage) {
        console.log('[GEMINI] Analyzing image with vision model');
        result = await ai.models.generateContent({
          model: selectedModel,
          contents: [
            { text: promptText + '\n\nAnalyze the document shown in this image:' },
            {
              inlineData: {
                mimeType: fileType,
                data: content
              }
            }
          ],
          config,
        });
      } else if (isPDF) {
        // Gemini reads PDFs natively, text and scanned pages alike. The regex
        // extractor can't inflate compressed streams and pulls "text" out of
        // embedded image bytes, so its output is only used as a no-Gemini fallback.
        console.log('[GEMINI] Sending PDF directly to Gemini');
        result = await ai.models.generateContent({
          model: selectedModel,
          contents: [
            { text: promptText + '\n\nAnalyze this PDF document:' },
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: content
              }
            }
          ],
          config,
        });
      } else {
        const textContent = extractTextFromContent(content);
        console.log('[GEMINI] Analyzing text document');
        result = await ai.models.generateContent({
          model: selectedModel,
          contents: `${promptText}\n\nDocument: ${fileName}\nContent:\n${textContent.substring(0, 50000)}`,
          config,
        });
      }

      const generatedText = result.text;
      if (!generatedText) {
        throw new InvalidGeminiResponseError();
      }

      let parsedData: unknown;
      try {
        parsedData = JSON.parse(generatedText);
      } catch {
        throw new InvalidGeminiResponseError();
      }
      const validated = validateDocumentAnalysis(parsedData);
      if (!validated) {
        throw new InvalidGeminiResponseError();
      }
      return validated;
    };

    let validatedAnalysis = await generate(prompt);

    // Guardrail: analysis must describe the letter, never advise on it.
    // Regenerate once with the offending fields named; strip what remains.
    const violations = findAdviceViolations(validatedAnalysis);
    if (violations.length > 0) {
      console.warn({ event: 'analysis_advice_regenerate', fields: violations });
      validatedAnalysis = await generate(
        `${prompt}\n\nYour previous answer broke the RULES in these fields: ${violations.join(', ')}. ` +
        'Rewrite them as neutral descriptions of what the document says, with no assessment of merit, defenses, risk, settlement or compliance.'
      );
      if (findAdviceViolations(validatedAnalysis).length > 0) {
        console.warn({ event: 'analysis_advice_stripped' });
        validatedAnalysis = stripAdvice(validatedAnalysis);
      }
    }

    return validatedAnalysis;
  } catch (error) {
    if (error instanceof InvalidGeminiResponseError) {
      throw error;
    }

    console.error('[GEMINI] Analysis request failed', {
      errorType: error instanceof Error ? error.name : 'UnknownError',
    });
    return null;
  }
}

function extractTextFromContent(content: string): string {
  try {
    const decoded = atob(content);
    const textContent = decoded.replace(/[^\x20-\x7E\n\r\t]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return textContent;
  } catch {
    return content;
  }
}

function calculateConfidence(pattern: RegExp, text: string, matchFound: boolean): number {
  if (!matchFound) return 0;

  const contextWords = text.toLowerCase().split(/\s+/);
  const patternStr = pattern.source.toLowerCase();

  let confidence = 0.7;

  if (patternStr.includes('plaintiff') || patternStr.includes('attorney')) {
    const relevantContext = contextWords.some(word =>
      ['plaintiff', 'attorney', 'counsel', 'esq', 'firm'].includes(word)
    );
    if (relevantContext) confidence += 0.2;
  }

  if (patternStr.includes('\\d')) {
    confidence += 0.1;
  }

  return Math.min(confidence, 1.0);
}

function extractEntities(text: string): {
  persons: string[];
  organizations: string[];
  dates: string[];
  amounts: string[];
  legalCitations: string[];
} {
  const entities = {
    persons: [] as string[],
    organizations: [] as string[],
    dates: [] as string[],
    amounts: [] as string[],
    legalCitations: [] as string[],
  };

  const personPatterns = [
    /\b([A-Z][a-z]+\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/g,
  ];

  const orgPatterns = [
    /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\s+(?:Law|Legal|LLP|LLC|P\.?C\.?|PLLC|Inc\.|Corp\.|Corporation))\b/g,
  ];

  const datePatterns = [
    /\b([A-Z][a-z]+\s+\d{1,2},?\s+\d{4})\b/g,
    /\b(\d{1,2}[\\/-]\d{1,2}[\\/-]\d{2,4})\b/g,
  ];

  const amountPatterns = [
    /\$\s?([\d,]+(?:\.\d{2})?)/g,
  ];

  const legalCitationPatterns = [
    /\b(42\s*U\.?S\.?C\.?\s*[^\s,;]+)/gi,
    /\b(28\s*C\.?F\.?R\.?\s*[^\s,;]+)/gi,
    /\b(WCAG\s*[\d.]+\s*[A-Z]*)/gi,
    /\b(Section\s*508)/gi,
    /\b(ADA\s*Title\s*(?:I{1,3}|\d+))/gi,
  ];

  personPatterns.forEach(pattern => {
    const matches = [...text.matchAll(pattern)];
    matches.forEach(match => {
      const person = match[1];
      if (!entities.persons.includes(person) && person.split(' ').length <= 3) {
        entities.persons.push(person);
      }
    });
  });

  orgPatterns.forEach(pattern => {
    const matches = [...text.matchAll(pattern)];
    matches.forEach(match => {
      const org = match[1];
      if (!entities.organizations.includes(org)) {
        entities.organizations.push(org);
      }
    });
  });

  datePatterns.forEach(pattern => {
    const matches = [...text.matchAll(pattern)];
    matches.forEach(match => {
      const date = match[1];
      if (!entities.dates.includes(date)) {
        entities.dates.push(date);
      }
    });
  });

  amountPatterns.forEach(pattern => {
    const matches = [...text.matchAll(pattern)];
    matches.forEach(match => {
      const amount = match[1];
      if (!entities.amounts.includes(amount)) {
        entities.amounts.push(amount);
      }
    });
  });

  legalCitationPatterns.forEach(pattern => {
    const matches = [...text.matchAll(pattern)];
    matches.forEach(match => {
      const citation = match[1];
      if (!entities.legalCitations.includes(citation)) {
        entities.legalCitations.push(citation);
      }
    });
  });

  return entities;
}

function analyzeDocumentWithRegex(text: string, fileName: string): DocumentAnalysis {
  const lowerText = text.toLowerCase();
  const confidenceScores: Record<string, number> = {};
  const extractedEntities = extractEntities(text);

  const isLegalDocument = lowerText.includes('attorney') ||
    lowerText.includes('law firm') ||
    lowerText.includes('plaintiff') ||
    lowerText.includes('defendant') ||
    lowerText.includes('demand') ||
    lowerText.includes('settlement') ||
    lowerText.includes('compliance') ||
    lowerText.includes('ada') ||
    lowerText.includes('americans with disabilities');

  const isMedicalDocument = lowerText.includes('patient') ||
    lowerText.includes('diagnosis') ||
    lowerText.includes('prescription') ||
    lowerText.includes('medical');

  const isFinancialDocument = lowerText.includes('invoice') ||
    lowerText.includes('balance due') ||
    lowerText.includes('payment') ||
    lowerText.includes('account');

  let documentType = 'General Document';
  if (isLegalDocument) {
    if (lowerText.includes('demand')) {
      documentType = 'Legal Demand Letter';
    } else if (lowerText.includes('complaint')) {
      documentType = 'Legal Complaint';
    } else if (lowerText.includes('settlement')) {
      documentType = 'Settlement Agreement';
    } else {
      documentType = 'Legal Notice';
    }
  } else if (isMedicalDocument) {
    documentType = 'Medical Document';
  } else if (isFinancialDocument) {
    documentType = 'Financial Document';
  }

  const namePatterns = [
    /plaintiff[:\s]+([A-Z][a-z]+\s+[A-Z][a-z]+)/i,
    /on behalf of[:\s]+([A-Z][a-z]+\s+[A-Z][a-z]+)/i,
    /claimant[:\s]+([A-Z][a-z]+\s+[A-Z][a-z]+)/i,
  ];

  let plaintiffName: string | undefined;
  for (const pattern of namePatterns) {
    const match = text.match(pattern);
    if (match) {
      plaintiffName = match[1];
      confidenceScores.plaintiffName = calculateConfidence(pattern, text, true);
      break;
    }
  }

  const attorneyPatterns = [
    /attorney[:\s]+([A-Z][a-z]+\s+[A-Z][a-z]+)/i,
    /counsel[:\s]+([A-Z][a-z]+\s+[A-Z][a-z]+)/i,
    /esq\.?[,\s]+([A-Z][a-z]+\s+[A-Z][a-z]+)/i,
  ];

  let attorneyName: string | undefined;
  for (const pattern of attorneyPatterns) {
    const match = text.match(pattern);
    if (match) {
      attorneyName = match[1];
      confidenceScores.attorneyName = calculateConfidence(pattern, text, true);
      break;
    }
  }

  const firmPatterns = [
    /([A-Z][a-z]+(?:\s+&\s+[A-Z][a-z]+|\s+[A-Z][a-z]+)*\s+(?:Law|Legal|LLP|LLC|P\.?C\.?|PLLC))/,
    /law\s+firm[:\s]+([A-Za-z\s&,]+)/i,
  ];

  let attorneyFirm: string | undefined;
  for (const pattern of firmPatterns) {
    const match = text.match(pattern);
    if (match) {
      attorneyFirm = match[1].trim();
      confidenceScores.attorneyFirm = calculateConfidence(pattern, text, true);
      break;
    }
  }

  const datePatterns = [
    /respond\s+(?:by|before|within)[:\s]+([A-Za-z]+\s+\d{1,2},?\s+\d{4})/i,
    /deadline[:\s]+([A-Za-z]+\s+\d{1,2},?\s+\d{4})/i,
    /(\d{1,2})[\\/-](\d{1,2})[\\/-](\d{2,4})/,
    /within\s+(\d+)\s+days/i,
  ];

  let responseDeadline: string | undefined;
  for (const pattern of datePatterns) {
    const match = text.match(pattern);
    if (match) {
      if (match[2] && match[3]) {
        const year = match[3].length === 2 ? '20' + match[3] : match[3];
        responseDeadline = `${year}-${match[1].padStart(2, '0')}-${match[2].padStart(2, '0')}`;
      } else if (match[1].includes('days')) {
        const days = parseInt(match[1]);
        const deadline = new Date();
        deadline.setDate(deadline.getDate() + days);
        responseDeadline = deadline.toISOString().split('T')[0];
      } else {
        responseDeadline = match[1];
      }
      confidenceScores.responseDeadline = calculateConfidence(pattern, text, true);
      break;
    }
  }

  const amountPatterns = [
    /\$([\d,]+(?:\.\d{2})?)/,
    /settlement[:\s]+(?:of\s+)?\$?([\d,]+)/i,
    /damages[:\s]+(?:of\s+)?\$?([\d,]+)/i,
  ];

  let settlementAmount: number | undefined;
  for (const pattern of amountPatterns) {
    const match = text.match(pattern);
    if (match) {
      settlementAmount = parseFloat(match[1].replace(/,/g, ''));
      confidenceScores.settlementAmount = calculateConfidence(pattern, text, true);
      break;
    }
  }

  const violationsCited: string[] = [];
  const wcagPatterns = [
    /WCAG\s*([\d.]+)/gi,
    /Section\s*508/gi,
    /ADA\s*Title\s*(I{1,3}|\d+)/gi,
    /(alt\s+text|color\s+contrast|keyboard\s+navigation|screen\s+reader)/gi,
  ];

  for (const pattern of wcagPatterns) {
    const matches = text.match(pattern);
    if (matches) {
      violationsCited.push(...matches.map(m => m.trim()));
    }
  }

  let urgencyLevel: 'low' | 'medium' | 'high' | 'critical' = 'medium';
  if (responseDeadline) {
    const deadline = new Date(responseDeadline);
    const today = new Date();
    const daysUntil = Math.ceil((deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (daysUntil <= 7) urgencyLevel = 'critical';
    else if (daysUntil <= 14) urgencyLevel = 'high';
    else if (daysUntil <= 30) urgencyLevel = 'medium';
    else urgencyLevel = 'low';
  } else if (settlementAmount && settlementAmount > 10000) {
    urgencyLevel = 'high';
  } else if (isLegalDocument) {
    urgencyLevel = 'medium';
  } else {
    urgencyLevel = 'low';
  }

  const keyPoints: string[] = [];
  if (documentType !== 'General Document') {
    keyPoints.push(`Document Type: ${documentType}`);
  }
  if (plaintiffName) {
    keyPoints.push(`Plaintiff/Claimant: ${plaintiffName}`);
  }
  if (attorneyName || attorneyFirm) {
    keyPoints.push(`Legal Representation: ${attorneyName || ''} ${attorneyFirm ? `(${attorneyFirm})` : ''}`.trim());
  }
  if (responseDeadline) {
    keyPoints.push(`Response Deadline: ${responseDeadline}`);
  }
  if (settlementAmount) {
    keyPoints.push(`Settlement/Damages Amount: $${settlementAmount.toLocaleString()}`);
  }
  if (violationsCited.length > 0) {
    keyPoints.push(`Violations Cited: ${[...new Set(violationsCited)].join(', ')}`);
  }

  if (keyPoints.length === 0) {
    keyPoints.push('Document uploaded successfully');
    keyPoints.push('Manual review recommended for detailed analysis');
  }

  const recommendedActions: string[] = [];
  if (isLegalDocument) {
    recommendedActions.push('Consult with an ADA compliance attorney immediately');
    if (responseDeadline) {
      recommendedActions.push(`Calendar the response deadline: ${responseDeadline}`);
    }
    recommendedActions.push('Gather documentation of your website accessibility efforts');
    recommendedActions.push('Run an accessibility audit on your website');
    if (settlementAmount) {
      recommendedActions.push('Review your insurance coverage for ADA claims');
    }
  } else if (isMedicalDocument) {
    recommendedActions.push('File document with relevant medical records');
    recommendedActions.push('Follow up with healthcare provider if needed');
  } else if (isFinancialDocument) {
    recommendedActions.push('Review payment terms and deadlines');
    recommendedActions.push('Verify accuracy of charges');
  } else {
    recommendedActions.push('Review document contents carefully');
    recommendedActions.push('Determine if any action is required');
  }

  const additionalResources: string[] = [];
  if (isLegalDocument) {
    additionalResources.push('ADA Compliance Attorneys in your area');
    additionalResources.push('Web Accessibility Guidelines (WCAG 2.1)');
    additionalResources.push('ADA Title III Technical Assistance');
    additionalResources.push('Professional Accessibility Auditors');
  } else {
    additionalResources.push('Help Center');
    additionalResources.push('Professional Resources Directory');
  }

  let documentSummary = '';
  if (isLegalDocument) {
    documentSummary = `This appears to be a ${documentType.toLowerCase()} `;
    if (plaintiffName) {
      documentSummary += `from ${plaintiffName} `;
    }
    if (attorneyFirm || attorneyName) {
      documentSummary += `represented by ${attorneyName || attorneyFirm} `;
    }
    documentSummary += 'regarding potential ADA accessibility violations. ';
    if (settlementAmount) {
      documentSummary += `The document references a potential settlement amount of $${settlementAmount.toLocaleString()}. `;
    }
    if (responseDeadline) {
      documentSummary += `A response is requested by ${responseDeadline}. `;
    }
    documentSummary += 'Immediate legal consultation is recommended.';
  } else {
    documentSummary = `This document (${fileName}) has been uploaded for analysis. `;
    documentSummary += `It appears to be a ${documentType.toLowerCase()}. `;
    documentSummary += 'Please review the extracted information and take appropriate action.';
  }

  return {
    documentSummary: documentSummary.trim(),
    documentType,
    keyPoints,
    recommendedActions,
    urgencyLevel,
    additionalResources,
    extractedData: {
      plaintiffName,
      attorneyName,
      attorneyFirm,
      responseDeadline,
      settlementAmount,
      violationsCited: violationsCited.length > 0 ? [...new Set(violationsCited)] : undefined,
    },
    confidenceScores,
    extractedEntities,
  };
}

Deno.serve(withErrorReporting('analyze-document', async (req: Request) => {
  const requestId = createRequestId();
  const allowedOrigins = getAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
  const responseHeaders = {
    ...getCorsHeaders(req, allowedOrigins, requestId),
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  };

  if (!isAllowedOrigin(req, allowedOrigins)) {
    return jsonResponse(req, { error: 'Origin not allowed' }, 403, allowedOrigins, requestId);
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: getCorsHeaders(req, allowedOrigins, requestId),
    });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: responseHeaders,
    });
  }

  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401,
        headers: responseHeaders,
      });
    }

    let requestBody: unknown;
    try {
      requestBody = await req.json();
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid request body' }), {
        status: 400,
        headers: responseHeaders,
      });
    }

    const validation = validateDocumentRequest(requestBody);
    if (!validation.ok) {
      return new Response(JSON.stringify({ error: validation.error }), {
        status: validation.status,
        headers: responseHeaders,
      });
    }

    const {
      fileContent,
      fileName,
      fileType,
      business_id,
    } = validation.value;

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = getSupabaseKey('SUPABASE_SECRET_KEYS');
    if (!supabaseKey) {
      return new Response(JSON.stringify({ error: 'Analysis service unavailable' }), {
        status: 503,
        headers: responseHeaders,
      });
    }
    const supabase = createClient(supabaseUrl, supabaseKey);
    const isAnonymous = auth.user.is_anonymous;

    // Pro model + detailed depth are reserved for the paid Response Kit.
    // Until purchases exist only administrators get them; the client's
    // request is never trusted on its own.
    let premiumAnalysis = false;
    if (!isAnonymous) {
      const { data: profile } = await supabase
        .from('user_profiles')
        .select('is_admin, status')
        .eq('id', auth.user.id)
        .maybeSingle();
      // is_admin is protected from self-service edits by
      // 20261102020000_protect_profile_privileged_fields.
      premiumAnalysis = profile?.is_admin === true && profile?.status === 'active';
    }
    const { modelPreference, analysisDepth, downgraded } = resolveAnalysisOptions(
      { modelPreference: validation.value.modelPreference, analysisDepth: validation.value.analysisDepth },
      { premiumAnalysis },
    );
    if (downgraded) {
      console.log({ event: 'analysis_options_downgraded', requestId });
    }

    // Check the plan's letter allowance before spending a Gemini call.
    // insert_demand_letter() checks it again under a lock when saving.
    const { data: quotaData, error: quotaError } = await supabase.rpc('letter_quota', {
      p_user_id: auth.user.id,
    });
    const letterQuota = quotaError ? null : parseQuota(quotaData);
    if (!letterQuota) {
      console.error({ event: 'demand_letter_quota_check_failed', requestId });
      return createErrorResponse('Unable to save demand letter', 503, responseHeaders, 'PERSISTENCE_ERROR');
    }
    if (!letterQuota.allowed) {
      return createErrorResponse(
        letterLimitMessage(letterQuota),
        429,
        responseHeaders,
        letterQuota.anonymous ? 'ANONYMOUS_LETTER_LIMIT' : 'LETTER_LIMIT',
      );
    }

    const isPDF = fileType === 'application/pdf';
    const isImage = fileType.startsWith('image/');

    let analysis: DocumentAnalysis;
    let aiModel = 'regex-enhanced-v2';
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
    const hasGeminiKey = geminiApiKey && geminiApiKey !== 'your_gemini_api_key_here';

    if (isImage || isPDF) {
      if (hasGeminiKey) {
        const geminiResult = await analyzeWithGemini(
          fileContent,
          fileType,
          fileName,
          modelPreference,
          analysisDepth
        );

        if (geminiResult) {
          analysis = geminiResult;
          aiModel = GEMINI_MODELS[modelPreference];
          console.log('[SUCCESS] Gemini analysis completed');
        } else {
          console.log('[WARN] Gemini analysis failed');

          if (isPDF) {
            const extractedText = await extractTextFromPDF(fileContent);
            if (extractedText.length > 100) {
              console.log('[INFO] Falling back to regex analysis for PDF text');
              analysis = analyzeDocumentWithRegex(extractedText, fileName);
            } else {
              return new Response(
                JSON.stringify({
                  error: 'Unable to analyze document'
                }),
                {
                  status: 500,
                  headers: responseHeaders,
                }
              );
            }
          } else {
            return new Response(
              JSON.stringify({
                  error: 'Unable to analyze document'
              }),
              {
                status: 500,
                  headers: responseHeaders,
              }
            );
          }
        }
      } else {
        if (isPDF) {
          const extractedText = await extractTextFromPDF(fileContent);
          if (extractedText.length > 100) {
            console.log('[INFO] Using regex analysis for PDF (no Gemini key)');
            analysis = analyzeDocumentWithRegex(extractedText, fileName);
          } else {
            return new Response(
              JSON.stringify({
                  error: 'Unable to analyze document'
              }),
              {
                status: 503,
                headers: responseHeaders,
              }
            );
          }
        } else {
          console.log('[ERROR] No Gemini API key configured - cannot analyze images');
          return new Response(
            JSON.stringify({
              error: 'Unable to analyze document'
            }),
            {
              status: 503,
              headers: responseHeaders,
            }
          );
        }
      }
    } else {
      const geminiResult = await analyzeWithGemini(
        fileContent,
        fileType,
        fileName,
        modelPreference,
        analysisDepth
      );

      if (geminiResult) {
        analysis = geminiResult;
        aiModel = GEMINI_MODELS[modelPreference];
      } else {
        const extractedText = extractTextFromContent(fileContent);
        analysis = analyzeDocumentWithRegex(extractedText, fileName);
        console.log('[INFO] Using regex analysis (Gemini not available)');
      }
    }

    const riskLevelMap: Record<string, string> = {
      'critical': 'critical',
      'high': 'high',
      'medium': 'medium',
      'low': 'low',
    };

    const letterPayload = {
      business_id: business_id || '',
      file_name: fileName,
      file_size: String(Math.round(fileContent.length * 0.75)),
      upload_date: new Date().toISOString(),
      plaintiff_name: analysis.extractedData.plaintiffName || '',
      attorney_name: analysis.extractedData.attorneyName || '',
      attorney_firm: analysis.extractedData.attorneyFirm || '',
      response_deadline: analysis.extractedData.responseDeadline || '',
      settlement_amount: analysis.extractedData.settlementAmount ? String(analysis.extractedData.settlementAmount) : '',
      violations_cited: analysis.extractedData.violationsCited ? { items: analysis.extractedData.violationsCited } : null,
      extracted_text: fileType.startsWith('image/') ? 'Image document - text extracted by AI' : extractTextFromContent(fileContent).substring(0, 50000),
      analysis_summary: analysis.documentSummary,
      risk_level: riskLevelMap[analysis.urgencyLevel] || 'medium',
      status: 'pending',
      confidence_scores: analysis.confidenceScores || {},
      extracted_entities: analysis.extractedEntities || {},
      ai_model_version: aiModel,
      processing_status: 'completed',
      // Full analysis, kept so saved letters can be reopened and shared.
      analysis_result: analysis,
    };

    const { data: letterId, error: letterError } = await supabase.rpc('insert_demand_letter', {
      p_user_id: auth.user.id,
      p_is_anonymous: isAnonymous,
      p_letter: letterPayload,
    });

    if (letterError) {
      if (isLetterLimitError(letterError)) {
        return createErrorResponse(
          letterLimitMessage(letterQuota),
          429,
          responseHeaders,
          letterQuota.anonymous ? 'ANONYMOUS_LETTER_LIMIT' : 'LETTER_LIMIT',
        );
      }
      console.error({ event: 'demand_letter_persistence_failed', requestId });
      return createErrorResponse('Unable to save demand letter', 503, responseHeaders, 'PERSISTENCE_ERROR');
    }

    return new Response(
      JSON.stringify({
        success: true,
        letter_id: letterId,
        analysis,
      }),
      {
        headers: responseHeaders,
      }
    );
  } catch (error) {
    console.error('Analysis request failed', {
      errorType: error instanceof Error ? error.name : 'UnknownError',
    });
    reportEdgeError('analyze-document', error, { requestId, withholdMessage: true });
    return new Response(
      JSON.stringify({
        error: 'Unable to analyze document',
      }),
      {
        status: 500,
        headers: responseHeaders,
      }
    );
  }
}));