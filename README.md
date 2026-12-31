# Tow foil

A 3D tow-in foil surfing game that runs in a web browser. You drive the jet ski, tow a foiler onto a wave, then become the foiler.

**Play it:** [tannerknauf.github.io/tow-foil](https://tannerknauf.github.io/tow-foil/)

**Controls:** arrow keys drive the ski. Going up a wave, hold Down to flip it or carve to spin it, and let go to straighten out. Space lets go of the rope, then pumps. One finger on the trackpad balances the foil. V changes the camera, P pauses. In Free Play, N skips to the next wave.

**What there is to do:** a campaign in three chapters, a tour against seven other surfers, a new challenge every day, 22 trophies, and Free Play with everything unlocked.

---

You don't need to know how to code to work on this. There are two jobs.

## If you want to change something

The easy way is to let Claude do the typing.

1. Go to [claude.ai](https://claude.ai) and connect your GitHub account in its settings.
2. Start a chat and paste this, with your own idea at the end:

   > Work on the GitHub repository for the Tow foil game. Read CLAUDE.md first. Make the change on a new branch, run the checks, and open a pull request for approval. My change: _make the seagulls dive at the jet ski_

3. Claude makes the change and opens a **pull request**. That just means "here is my change, please say yes or no".
4. A few minutes later a comment shows up on it with a link to play your version.

You can't break the real game. Nothing changes until it is approved.

## If you are the one approving

1. GitHub emails you when there is something to look at. Open the link.
2. Read what changed, then click **Play this version** in the comment and try it.
3. Look for the green tick. A red cross means the automatic check found something broken, so don't approve it yet.
4. Happy? **Files changed** > **Review changes** > **Approve**, then the green **Merge pull request** button. The real game updates in a minute or two.
5. Not happy? Type what you want different in the comment box. Nothing changes until you merge.

**Changed your mind afterwards?** Open the merged pull request and press **Revert**. That makes a new one that puts everything back.
