// Unit tests for the Portuguese and English number formatter in lib/numbers.js.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeNumbers } from "../lib/numbers.js";

describe("normalizeNumbers: cardinal numbers", () => {
  it("converts units, tens, hundreds and scales", () => {
    assert.equal(normalizeNumbers("tenho vinte e três anos"), "tenho 23 anos");
    assert.equal(normalizeNumbers("custa cento e vinte reais"), "custa 120 reais");
    assert.equal(normalizeNumbers("Tem mais de trezentos anos."), "Tem mais de 300 anos.");
    assert.equal(normalizeNumbers("mil e duzentos"), "1200");
    assert.equal(normalizeNumbers("dois mil e vinte e seis"), "2026");
    assert.equal(normalizeNumbers("vinte mil"), "20.000");
    assert.equal(normalizeNumbers("dois milhões e quinhentos mil"), "2.500.000");
    assert.equal(normalizeNumbers("um milhão"), "1.000.000");
    assert.equal(normalizeNumbers("dois bilhões quatro milhões e duzentos mil"), "2.004.200.000");
    assert.equal(normalizeNumbers("cem, cento e cinco, novecentos e noventa e nove"), "100, 105, 999");
  });

  it("does not swallow an 'e' that joins separate numbers", () => {
    assert.equal(normalizeNumbers("dois e três"), "2 e 3");
    assert.equal(normalizeNumbers("cem e duzentos"), "100 e 200");
    assert.equal(normalizeNumbers("um e dois"), "um e 2");
  });

  it("keeps punctuation boundaries", () => {
    assert.equal(normalizeNumbers("dois, três e quatro"), "2, 3 e 4");
    assert.equal(normalizeNumbers("(cinco)"), "(5)");
  });

  it("leaves text without number words untouched", () => {
    const text = "Se o Qwen3-ASR vencer o Parakeet, unifica tudo no llama-server e remove a pasta bin/whisper/ por favor";
    assert.equal(normalizeNumbers(text), text);
    assert.equal(normalizeNumbers(""), "");
  });
});

describe("normalizeNumbers: decimals and percent", () => {
  it("converts decimals with vírgula and ponto", () => {
    assert.equal(normalizeNumbers("três vírgula catorze"), "3,14");
    assert.equal(normalizeNumbers("um vírgula cinco"), "1,5");
    assert.equal(normalizeNumbers("zero vírgula seis"), "0,6");
    assert.equal(normalizeNumbers("zero ponto seis"), "0.6");
    assert.equal(normalizeNumbers("um ponto sete B"), "1.7 B");
    assert.equal(normalizeNumbers("um vírgula zero cinco"), "1,05");
  });

  it("converts NUMBER por cento to %", () => {
    assert.equal(normalizeNumbers("menor de cinco por cento"), "menor de 5%");
    assert.equal(normalizeNumbers("dois vírgula cinco por cento"), "2,5%");
    assert.equal(normalizeNumbers("cem por cento"), "100%");
    assert.equal(normalizeNumbers("um por cento ao mês"), "1% ao mês");
  });

  it("also handles numbers the ASR already emitted as digits", () => {
    assert.equal(normalizeNumbers("5 por cento"), "5%");
    assert.equal(normalizeNumbers("5,5 por cento"), "5,5%");
  });
});

describe("normalizeNumbers: articles and ambiguity guards", () => {
  it("keeps 'um/uma' as articles", () => {
    assert.equal(normalizeNumbers("um evento no Google Calendar"), "um evento no Google Calendar");
    assert.equal(normalizeNumbers("um reminder de notificação"), "um reminder de notificação");
    assert.equal(normalizeNumbers("ela usava um chapéu grande"), "ela usava um chapéu grande");
    assert.equal(normalizeNumbers("um ponto importante"), "um ponto importante");
    assert.equal(normalizeNumbers("uma mulher em voz alta"), "uma mulher em voz alta");
  });

  it("converts 'um/uma' when it is clearly a quantity", () => {
    assert.equal(normalizeNumbers("daqui a uma semana"), "daqui a 1 semana");
    assert.equal(normalizeNumbers("um dia antes do evento"), "1 dia antes do evento");
    assert.equal(normalizeNumbers("um real"), "1 real");
    assert.equal(normalizeNumbers("dia um, número um, capítulo um"), "dia 1, número 1, capítulo 1");
    assert.equal(normalizeNumbers("às uma"), "às 1");
  });

  it("keeps 'dois/duas' after personal pronouns but converts elsewhere", () => {
    assert.equal(normalizeNumbers("nós dois"), "nós dois");
    assert.equal(normalizeNumbers("vocês duas"), "vocês duas");
    assert.equal(normalizeNumbers("os dois"), "os 2");
    assert.equal(normalizeNumbers("às duas horas"), "às 2 horas");
    assert.equal(normalizeNumbers("duas semanas"), "2 semanas");
  });

  it("keeps the Google Calendar reference phrasing intact apart from numbers", () => {
    const input =
      "Crie um evento no Google Calendar para levar a Ana no médico no Hospital São Luiz daqui a uma semana, por favor. " +
      "Adicione também um reminder de notificação de um dia antes do evento.";
    const expected =
      "Crie um evento no Google Calendar para levar a Ana no médico no Hospital São Luiz daqui a 1 semana, por favor. " +
      "Adicione também um reminder de notificação de 1 dia antes do evento.";
    assert.equal(normalizeNumbers(input), expected);
  });
});

describe("normalizeNumbers: English cardinals", () => {
  it("converts units, teens, tens, hundreds and scales with comma grouping", () => {
    assert.equal(normalizeNumbers("I have twenty three apples"), "I have 23 apples");
    assert.equal(normalizeNumbers("twenty-one days, thirty-two dollars"), "21 days, 32 dollars");
    assert.equal(normalizeNumbers("three hundred twenty five"), "325");
    assert.equal(normalizeNumbers("three hundred and twenty-five"), "325");
    assert.equal(normalizeNumbers("one hundred and five"), "105");
    assert.equal(normalizeNumbers("one thousand"), "1000");
    assert.equal(normalizeNumbers("two thousand and twenty six"), "2026");
    assert.equal(normalizeNumbers("twenty thousand"), "20,000");
    assert.equal(normalizeNumbers("two million five hundred thousand"), "2,500,000");
    assert.equal(normalizeNumbers("one billion"), "1,000,000,000");
    assert.equal(normalizeNumbers("one hundred and twenty three thousand four hundred and fifty six"), "123,456");
  });

  it("handles 'a hundred', 'a thousand' and 'a million' as quantities", () => {
    assert.equal(normalizeNumbers("a hundred dollars and a thousand more"), "100 dollars and 1000 more");
    assert.equal(normalizeNumbers("a million reasons"), "1,000,000 reasons");
    assert.equal(normalizeNumbers("a reminder for a meeting about an event"), "a reminder for a meeting about an event");
    assert.equal(normalizeNumbers("an hour, a report"), "an hour, a report");
  });

  it("does not swallow an 'and' that joins separate numbers", () => {
    assert.equal(normalizeNumbers("two and three, one and two"), "2 and 3, 1 and 2");
    assert.equal(normalizeNumbers("two, three and four"), "2, 3 and 4");
  });

  it("converts decimals and percent", () => {
    assert.equal(normalizeNumbers("three point one four"), "3.14");
    assert.equal(normalizeNumbers("zero point six"), "0.6");
    assert.equal(normalizeNumbers("two point five percent"), "2.5%");
    assert.equal(normalizeNumbers("five percent"), "5%");
    assert.equal(normalizeNumbers("five per cent"), "5%");
    assert.equal(normalizeNumbers("100 percent"), "100%");
    assert.equal(normalizeNumbers("5 percent"), "5%");
    assert.equal(normalizeNumbers("5.5 percent"), "5.5%");
  });

  it("keeps 'one' in pronoun, idiom and proper-name contexts but converts quantities", () => {
    assert.equal(
      normalizeNumbers("one of the best, no one knows, the one I want, one by one, this one works, any one of them, one another"),
      "one of the best, no one knows, the one I want, one by one, this one works, any one of them, one another",
    );
    assert.equal(normalizeNumbers("Xbox One and One Piece"), "Xbox One and One Piece");
    assert.equal(normalizeNumbers("in one week"), "in 1 week");
    assert.equal(normalizeNumbers("one percent"), "1%");
    assert.equal(normalizeNumbers("one hundred and one"), "101");
  });
});
