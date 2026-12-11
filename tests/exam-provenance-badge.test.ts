import { describe, it, expect } from "vitest";
import { extractExamsFromText, detectQuestionExams } from "../src/lib/mcqImport/examDetector";
import { formatStructuredQuestion } from "../src/utils/questionFormatter";

describe("Exam & Year Provenance Tags — Detection & Formatting", () => {
  it("detects trailing bracketed exam and year at end of question line", () => {
    const raw = "राजस्थान की सबसे लंबी नदी कौन सी है? [RPSC RAS Pre 2021]";
    const res = extractExamsFromText(raw);
    expect(res.exams.length).toBe(1);
    expect(res.exams[0].examName).toBe("RPSC RAS Pre");
    expect(res.exams[0].year).toBe(2021);
    expect(res.cleanText).toBe("राजस्थान की सबसे लंबी नदी कौन सी है?");
  });

  it("detects Hindi devanagari trailing bracketed exam and year", () => {
    const raw = "प्रजामंडल आंदोलन का नेतृत्व किसने किया था? (पटवार भर्ती परीक्षा २०२१)";
    const res = extractExamsFromText(raw);
    expect(res.exams.length).toBe(1);
    expect(res.exams[0].examName).toContain("पटवार");
    expect(res.exams[0].year).toBe(2021);
    expect(res.cleanText).toBe("प्रजामंडल आंदोलन का नेतृत्व किसने किया था?");
  });

  it("detects multi-exam repeated occurrences accurately", () => {
    const questionObj = {
      text: "हवामहल का निर्माण किसने करवाया था?",
      examHistory: [
        { examName: "RPSC RAS Pre", year: 2018 },
        { examName: "RSMSSB Patwar", year: 2021 },
        { examName: "Rajasthan Police Constable", year: 2022 },
      ],
    };
    const detection = detectQuestionExams(questionObj);
    expect(detection.isPYQ).toBe(true);
    expect(detection.examHistory.length).toBe(3);
    expect(detection.examHistory.map(e => e.examName)).toEqual([
      "RPSC RAS Pre",
      "RSMSSB Patwar",
      "Rajasthan Police Constable",
    ]);
  });

  it("formats match-the-following सूची-I को सूची-II से सुमेलित कीजिए without splitting the intro sentence", () => {
    const q25 = `सूची-I को सूची-II से सुमेलित कीजिए:\nसूची-I (समाचार पत्र)\n1. नवीन राजस्थान\n2. लोकवाणी\n3. नवज्योति\n4. जयभूमि\n\nसूची-II (प्रकाशन वर्ष)\na. 1922 ई.\nb. 1943 ई.\nc. 1936 ई.\nd. 1940 ई.`;
    const res25 = formatStructuredQuestion(q25);
    expect(res25.isStructured).toBe(true);
    expect(res25.intro).toBe("सूची-I को सूची-II से सुमेलित कीजिए:");
    expect(res25.items).toHaveLength(2);
    expect(res25.items[0].label).toBe("सूची-I");
    expect(res25.items[0].text).toContain("(समाचार पत्र)");
    expect(res25.items[0].text).toContain("1. नवीन राजस्थान");
    expect(res25.items[1].label).toBe("सूची-II");
    expect(res25.items[1].text).toContain("(प्रकाशन वर्ष)");
    expect(res25.items[1].text).toContain("a. 1922 ई.");

    const q56 = `सूची-I को सूची-II से सुमेलित कीजिए:\nसूची-I (स्वतंत्रता संग्राम कालीन समाचार पत्र)\nA. नवजीवन (1939 ई., अजमेर)\nB. प्रजासेवक (1940 ई., जोधपुर)\nC. राजस्थान हेराल्ड (1942 ई., जयपुर)\nD. रियासती (1945 ई., जोधपुर)\nसूची-II (संपादक)\n1. अचलेश्वर प्रसाद शर्मा\n2. नारायण सिंह एवं कनक मधुकर\n3. सुमनेश जोशी\n4. केसरलाल जैन\nनीचे दिए गए कूट से सही उत्तर चुनिए:`;
    const res56 = formatStructuredQuestion(q56);
    expect(res56.isStructured).toBe(true);
    expect(res56.intro).toBe("सूची-I को सूची-II से सुमेलित कीजिए:");
    expect(res56.items).toHaveLength(2);
    expect(res56.items[0].label).toBe("सूची-I");
    expect(res56.items[0].text).toContain("A. नवजीवन (1939 ई., अजमेर)");
    expect(res56.items[1].label).toBe("सूची-II");
    expect(res56.items[1].text).toContain("(संपादक)");
    expect(res56.items[1].text).toContain("1. अचलेश्वर प्रसाद शर्मा");
    expect(res56.outro).toBe("नीचे दिए गए कूट से सही उत्तर चुनिए:");
  });

  it("formats paired सूची-I -> सूची-II arrow rows cleanly into separate सूची-I and सूची-II blocks", () => {
    const qPaired = `प्रमुख मेलों को उनके सही जिले एवं तहसील/स्थान से सुमेलित कीजिए:
सूची-I (मेला) -> सूची-II (जिला व स्थान)
A. डिग्गी कल्याणजी का मेला ->
1. करौली जिले की हिन्डौन तहसील (चंदनगांव)
B. श्री महावीरजी का मेला ->
2. बीकानेर जिले की नोखा तहसील (देशनोक)
C. करणी माता का मेला ->
3. टोंक जिले की मालपुरा तहसील (डिग्गीपुरी)`;

    const res = formatStructuredQuestion(qPaired);
    expect(res.isStructured).toBe(true);
    expect(res.intro).toBe("प्रमुख मेलों को उनके सही जिले एवं तहसील/स्थान से सुमेलित कीजिए:");
    expect(res.items).toHaveLength(2);
    expect(res.items[0].label).toBe("सूची-I");
    expect(res.items[0].text).toContain("(मेला)");
    expect(res.items[0].text).toContain("A. डिग्गी कल्याणजी का मेला");
    expect(res.items[0].text).toContain("B. श्री महावीरजी का मेला");
    expect(res.items[0].text).toContain("C. करणी माता का मेला");
    expect(res.items[0].text).not.toContain("करौली");
    expect(res.items[1].label).toBe("सूची-II");
    expect(res.items[1].text).toContain("(जिला व स्थान)");
    expect(res.items[1].text).toContain("1. करौली जिले की हिन्डौन तहसील (चंदनगांव)");
    expect(res.items[1].text).toContain("2. बीकानेर जिले की नोखा तहसील (देशनोक)");
    expect(res.items[1].text).toContain("3. टोंक जिले की मालपुरा तहसील (डिग्गीपुरी)");
    expect(res.items[1].text).not.toContain("डिग्गी कल्याणजी");
  });
});
