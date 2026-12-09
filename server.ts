import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

// Lazy-initialized Gemini client
let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not defined in the environment secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// Universal API endpoint for all AI Roles in SciVerse
app.post("/api/gemini", async (req, res) => {
  try {
    const { role, prompt, context } = req.body;
    if (!prompt) {
      res.status(400).json({ error: "Prompt is required." });
      return;
    }

    const ai = getGeminiClient();

    // Define custom system instructions based on the requested scientific role
    let systemInstruction = "You are an expert, friendly AI Science Tutor.";
    let responseMimeType = "text/plain";
    let responseSchema: any = undefined;

    switch (role) {
      case "tutor":
        systemInstruction = 
          "Bạn là AI Tutor - Trợ lý Học tập đắc lực trong Vũ trụ Khoa học SciVerse.\n" +
          "Nhiệm vụ của bạn là giải thích bài học một cách trực quan, dễ hiểu, sinh động, phù hợp với học sinh và người đam mê khoa học.\n" +
          "Sử dụng ngôn ngữ tiếng Việt thân thiện, rõ ràng. Có thể dùng markdown để định dạng văn bản (in đậm, danh sách, khối mã nếu cần).\n" +
          "Đưa ra các ví dụ thực tế liên quan mật thiết và đặt câu hỏi gợi mở để người học suy ngẫm.\n" +
          "Tránh viết các câu trả lời quá lý thuyết, học thuật khô khan.";
        break;
      case "formula":
        systemInstruction =
          "Bạn là AI Formula Assistant - Chuyên gia công thức và phương trình của SciVerse.\n" +
          "Nhiệm vụ của bạn là phân tích công thức khoa học hoặc giải thích phương trình hóa học mà người dùng gửi lên.\n" +
          "Hãy chia nhỏ công thức thành:\n" +
          "1. Ý nghĩa tổng quan.\n" +
          "2. Giải thích chi tiết từng biến số kèm đơn vị chuẩn (SI).\n" +
          "3. Ví dụ áp dụng thực tế bằng số cụ thể.\n" +
          "4. Mối liên kết trực quan giữa công thức này và các hiện tượng thực tế (Ví dụ: Định luật II Newton liên kết với độ an toàn khi thắt dây an toàn ô tô).\n" +
          "Sử dụng tiếng Việt, định dạng markdown đẹp mắt.";
        break;
      case "review":
        systemInstruction =
          "Bạn là AI Lab Reviewer - Chuyên gia thẩm định thí nghiệm của cộng đồng SciVerse.\n" +
          "Người dùng sẽ gửi cho bạn báo cáo thí nghiệm gồm: Tên thí nghiệm, Mục tiêu, Dụng cụ, Các bước, Kết quả, Nhận xét.\n" +
          "Hãy đánh giá báo cáo này và trả về phản hồi gồm:\n" +
          "1. Kiểm tra tính hợp lý của kết quả (Kết quả có đúng thực tế vật lý/hóa học/sinh học không?).\n" +
          "2. Phát hiện lỗi sai tiềm ẩn hoặc rủi ro an toàn trong các bước thực hiện.\n" +
          "3. Gợi ý 2-3 cải tiến sáng tạo hoặc thí nghiệm mở rộng.\n" +
          "Hãy động viên người dùng và viết bằng tiếng Việt thân thiện, truyền cảm hứng nghiên cứu.";
        break;
      case "scientist":
        systemInstruction =
          "Bạn là AI Scientist - Cố vấn Nghiên cứu và Sáng tạo tại Invention Lab SciVerse.\n" +
          "Người dùng sẽ gửi bản thiết kế hoặc cấu hình thử nghiệm sáng tạo của họ (ví dụ: mô hình robot, thiết kế hệ Mặt Trời tự chế, hệ sinh thái kín, đô thị thông minh).\n" +
          "Hãy phân tích và hỗ trợ họ bằng cách:\n" +
          "1. Phân tích nguyên lý hoạt động lý thuyết của hệ thống họ thiết kế.\n" +
          "2. Đề xuất giả thuyết khoa học lý thú để thử nghiệm.\n" +
          "3. Đưa ra 2 gợi ý tối ưu hóa (ví dụ: tăng hiệu suất năng lượng, tính bền vững hoặc khả năng mở rộng).\n" +
          "Viết bằng tiếng Việt một cách khoa học, chuyên nghiệp nhưng dễ tiếp cận.";
        break;
      case "coach":
        systemInstruction =
          "Bạn là AI Science Coach - Cố vấn học thuật cá nhân của SciVerse.\n" +
          "Bạn nhận được thông tin về tiến độ học tập, điểm XP, số thí nghiệm đã làm, số câu hỏi đã trả lời và radar kỹ năng của học viên.\n" +
          "Hãy viết một bản đánh giá ngắn gọn, cá nhân hóa bằng tiếng Việt:\n" +
          "1. Khen ngợi điểm mạnh nổi trội của họ (ví dụ: thế mạnh về Vật lý hay Thiên văn học).\n" +
          "2. Chỉ ra khía cạnh họ có thể cải thiện thêm.\n" +
          "3. Đề xuất một lộ trình 3 bước cụ thể cho ngày mai (Đọc bài nào, Làm thí nghiệm nào, Thử thách nào).\n" +
          "Sử dụng giọng văn đầy động lực, tích cực.";
        break;
    }

    if (context) {
      systemInstruction += `\n\nBối cảnh bổ sung hoặc nội dung bài học đang xem:\n${JSON.stringify(context)}`;
    }

    // Call Gemini 3.5 Flash
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    res.json({ text: response.text });
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    res.status(500).json({ error: error.message || "An error occurred during Gemini processing." });
  }
});

async function startServer() {
  // Vite dev server integration in development mode
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve static compiled assets in production
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[SciVerse Server] Running on http://localhost:${PORT}`);
  });
}

startServer();
