/*
 * Token counts, as the agents' models count them. The agents run on OpenAI models, which read text
 * as tokens (word pieces), not characters: a skill's size in the model's context is its token count.
 *
 * js-tiktoken is the JavaScript port of tiktoken, OpenAI's tokenizer, and o200k_base is the
 * encoding of GPT-4o and the models after it. The same text gives the same number as Python's
 * `len(tiktoken.get_encoding("o200k_base").encode(text, disallowed_special=()))`.
 */

export type TokenCounter = (text: string) => number;

let loading: Promise<TokenCounter> | undefined;

/**
 * The counter. Its vocabulary is about 2 MB, so it is a chunk of its own: fetched the first time
 * this is called, then kept.
 */
export function loadTokenCounter(): Promise<TokenCounter> {
  if (!loading) {
    loading = Promise.all([import("js-tiktoken/lite"), import("js-tiktoken/ranks/o200k_base")]).then(
      ([{ Tiktoken }, { default: ranks }]): TokenCounter => {
        const encoding = new Tiktoken(ranks);
        // No special tokens: "<|endoftext|>" in a skill is counted as the text it is, not refused.
        return (text) => encoding.encode(text, [], []).length;
      },
    );
    // A fetch that failed is not kept: the next call tries again.
    loading.catch(() => { loading = undefined; });
  }
  return loading;
}
