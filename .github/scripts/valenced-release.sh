#!/usr/bin/env bash
set -euo pipefail

case "${1:-}" in
    check-pool)
        base="${2:-}"
        # New branches and manual runs have no preceding event revision.
        if [[ -z "$base" || "$base" = 0000000000000000000000000000000000000000 ]]; then
            exit 0
        fi
        changed="$(git diff --name-only --no-renames --diff-filter=DMT "$base" HEAD -- 'valenced/pool/*.zip')"
        if [[ -n "$changed" ]]; then
            echo "::error::Published Valenced ZIPs must be kept. Use a new version for changes."
            printf '%s\n' "$changed"
            exit 1
        fi
        ;;
    notes)
        # Versions already published when the workflow was adopted are history.
        baseline=eb99702905cc1b33f00baac6777258d9426c0cab
        archives="$(git diff --name-only --no-renames --diff-filter=A "$baseline" HEAD -- 'valenced/pool/*.zip')"
        if [[ -z "$archives" ]]; then
            echo "No Valenced releases since the workflow was added."
            exit 0
        fi

        released="$(gh api --paginate "repos/$GITHUB_REPOSITORY/releases" \
            --jq '.[] | select(.draft | not) | .tag_name')"
        while IFS= read -r archive; do
            tag="${archive##*/}"
            tag="${tag%.zip}"
            if grep -Fxq -- "$tag" <<< "$released"; then
                continue
            fi
            commit="$(git log -1 --diff-filter=A --format=%H HEAD -- "$archive")"
            if tagged_commit="$(git rev-parse --verify --quiet "refs/tags/$tag^{commit}")" \
                && [[ "$tagged_commit" != "$commit" ]]; then
                echo "::error::Tag $tag points to $tagged_commit; the ZIP was published in $commit."
                exit 1
            fi

            version="${tag##*@}"
            flags=(--latest=false)
            if [[ "$version" == *-* ]]; then
                flags+=(--prerelease)
            fi
            url="https://raw.githubusercontent.com/$GITHUB_REPOSITORY/$commit/$archive"
            gh release create "$tag" --target "$commit" --title "$tag" "${flags[@]}" \
                --notes "Published \`${tag%@*}\` version \`$version\`. [Download the Valenced ZIP]($url)."
        done <<< "$archives"
        ;;
    *)
        echo "Usage: $0 check-pool [previous-commit] | notes" >&2
        exit 2
        ;;
esac
