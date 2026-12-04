import {questionStatus,submitQuestions} from "../../../lib/ai-question-service";

export const dynamic="force-dynamic";
export async function GET(request:Request){return questionStatus(request);}
export async function POST(request:Request){return submitQuestions(request);}
