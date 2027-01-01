import { liveSaleService } from "@chatbotx.io/business"
import { ChatbotXException } from "@chatbotx.io/business/errors"
import {
  LowJobAction,
  type LowJobReplayMissedComment,
  lowQueue,
} from "@chatbotx.io/worker-config"
import { scanPostComments } from "@/features/shared/comment-automation/lib/missed-comments"
import { logger } from "@/lib/log"

const refused = (message: string) =>
  new ChatbotXException(message, "liveSaleRefused", 409)

/**
 * Reads the post's comments from Facebook and queues the ones the sale has not
 * seen, for when a webhook was late or lost. They are stored like any comment
 * and run no automation, so pulling twice bills nothing twice.
 */
export async function pullLiveComments(input: {
  workspaceId: string
  liveSaleId: string
}) {
  const { workspaceId, liveSaleId } = input
  const { post, since, seenCommentIds } =
    await liveSaleService.findPullTarget(input)
  if (post.channel !== "messenger") {
    throw refused("Comments can only be pulled from Facebook posts.")
  }

  let scanned: Awaited<ReturnType<typeof scanPostComments>>
  try {
    scanned = await scanPostComments({
      type: "messenger",
      workspaceId,
      postId: post.externalPostId,
      since,
      inboxId: post.inboxId,
    })
  } catch (error) {
    logger.warn(
      { err: error, workspaceId, liveSaleId },
      "live-sale: reading the post's comments failed",
    )
    throw refused("Facebook did not return the comments. Try again.")
  }

  const missing = scanned
    .filter((comment) => !seenCommentIds.has(comment.commentData.commentId))
    // Oldest first: whoever asked first is served first.
    .sort(
      (left, right) =>
        left.commentData.createdTime - right.commentData.createdTime,
    )

  await lowQueue.addBulk(
    missing.map((comment) => {
      const data: LowJobReplayMissedComment = {
        type: LowJobAction.replayMissedComment,
        data: {
          workspaceId,
          integrationType: "messenger",
          integrationIdentifier: comment.integrationIdentifier,
          commentData: comment.commentData,
          replay: { liveSaleId },
        },
      }
      return {
        name: LowJobAction.replayMissedComment,
        data,
        opts: {
          // A second pull while these wait queues nothing more.
          jobId: `live-pull-${liveSaleId}-${comment.commentData.commentId}`,
          removeOnComplete: true,
          removeOnFail: true,
          attempts: 1,
        },
      }
    }),
  )
  return { queued: missing.length }
}
