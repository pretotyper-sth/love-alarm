export async function saveMessageReaction({ emoji, send, update }) {
  update(emoji);
  try {
    const result = await send();
    update(result.reaction.emoji);
    return result;
  } catch (error) {
    update(null);
    throw error;
  }
}
