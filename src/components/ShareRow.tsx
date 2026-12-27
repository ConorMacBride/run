import { useState } from 'react'
import { linkHash } from '../lib/link'
import { rowLabel, UNITS, type Distance, type Spot } from '../lib/pace'
import { Share } from './icons'

interface Props {
  distance: Distance
  spot: Spot
  /** The finish time in the table. */
  shown: string
}

/** Opens the phone's share sheet, or copies the link where there is none. */
export function ShareRow({ distance, spot, shown }: Props) {
  const [copied, setCopied] = useState<boolean | null>(null)
  const url = location.origin + location.pathname + linkHash({ distance: distance.id, ...spot })

  const share = async () => {
    setCopied(null)
    if (navigator.share) {
      const words = `${distance.name} in ${shown} at ${rowLabel(spot)} ${UNITS[spot.unit].name}`
      try {
        // One piece of text. Given a separate url, iOS copies two items and many apps paste only the first.
        return await navigator.share({ text: `${words}\n${url}` })
      } catch (error) {
        // Closing the share sheet is not a failure, and nor is a second tap while it opens.
        if (error instanceof DOMException && ['AbortError', 'InvalidStateError'].includes(error.name)) return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="share">
      <button type="button" onClick={share}>
        <Share />
        Share this row
      </button>
      <span role="status">
        {copied === true && 'Link copied'}
        {copied === false && (
          <>
            Copy this link: <a href={url}>{url}</a>
          </>
        )}
      </span>
    </div>
  )
}
