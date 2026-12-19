import { Router } from "express";
import { GoogleGenAI } from "@google/genai";
import env from "../../config/env.js";

export const chatRoute =  Router()  


chatRoute.get("/general", async (req, res) => {

const ai = new GoogleGenAI({apiKey: env.GEMINI_API_KEY, });

const interaction = await ai.interactions.create({
  model: env.GEMINI_MODEL,
  input: "Explain how AI works in a few words",
});
console.log(interaction.output_text);



    res.status(200).json({
        success: true,
        message: "Chat route is working",
    });
});