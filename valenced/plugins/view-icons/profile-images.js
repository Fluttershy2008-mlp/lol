    function profileImageUrl(path, source) {
        if (!safeString(source)) return null;
        const pathname = optional(() => new URL(source, "https://cdn.discordapp.com").pathname);
        return pathname?.startsWith(`/${path}/`) ? source : null;
    }

    function userTargets(user, guildId, displayProfile) {
        if (!user?.id) return [];
        const userId = user.id;
        const globalUser = optional(() => UserStore?.getUser?.(userId)) ?? user;
        const globalProfile = optional(() => UserProfileStore?.getUserProfile?.(userId));
        const displayGuildId = displayProfile?.guildId ?? displayProfile?.guild_id;
        const mainDisplay = !guildId || displayProfile?.guildId === null ? displayProfile : null;
        const mainProfile = displayProfile?._userProfile;
        const targets = [];
        const add = (label, url, width = 512, height = 512) => {
            if (url) targets.push({ label, url, width, height });
        };
        const mainLabel = guildId ? "Main " : "";
        const avatarPath = `avatars/${userId}`;
        const displayedAvatar = displayProfile?.avatarUrl ?? displayProfile?.avatarURL;
        const mainAvatar = cdnUrl(avatarPath, safeString(globalUser.avatar))
            ?? profileImageUrl(avatarPath, iconUrl("getUserAvatarURL", globalUser, true))
            ?? profileImageUrl(avatarPath, optional(() => globalUser.getAvatarURL?.(null, 4096, true)))
            ?? profileImageUrl(avatarPath, displayedAvatar)
            ?? defaultAvatarUrl(globalUser);
        add(`${mainLabel}Avatar`, mainAvatar);

        const bannerOptions = { canAnimate: true, size: 2048 };
        const displayedBanner = optional(() => displayProfile?.getBannerURL?.(bannerOptions))
            ?? displayProfile?.bannerUrl ?? displayProfile?.bannerURL;
        const mainBannerPath = `banners/${userId}`;
        const mainBanner = safeString(mainProfile?.banner) ?? safeString(globalProfile?.banner)
            ?? safeString(globalUser.banner) ?? safeString(mainDisplay?.banner);
        const mainBannerUrl = cdnUrl(mainBannerPath, mainBanner)
            ?? profileImageUrl(mainBannerPath, optional(() => mainProfile?.getBannerURL?.(bannerOptions)))
            ?? profileImageUrl(mainBannerPath, optional(() => globalProfile?.getBannerURL?.(bannerOptions)))
            ?? profileImageUrl(mainBannerPath, displayedBanner);
        add(`${mainLabel}Banner`, mainBannerUrl, 1024, 400);

        const mainDecoration = getDecorationData(mainProfile) ?? getDecorationData(globalProfile)
            ?? getDecorationData(globalUser) ?? getDecorationData(mainDisplay);
        const mainDecorationUrl = getDecorationUrl(mainDecoration);
        add(`${mainLabel}Avatar Decoration`, mainDecorationUrl);

        if (!guildId) return targets;
        const member = optional(() => GuildMemberStore?.getMember?.(guildId, userId));
        const memberProfile = optional(() => UserProfileStore?.getGuildMemberProfile?.(userId, guildId));
        const serverDisplay = !displayGuildId || displayGuildId === guildId ? displayProfile : null;
        const displayedMember = serverDisplay?._guildMemberProfile;
        const memberPath = `guilds/${guildId}/users/${userId}`;
        const memberAvatar = safeString(member?.avatar) ?? safeString(displayedMember?.avatar)
            ?? safeString(memberProfile?.avatar);
        const memberAvatarUrl = cdnUrl(`${memberPath}/avatars`, memberAvatar)
            ?? profileImageUrl(`${memberPath}/avatars`, displayedAvatar);
        add("Server Profile Avatar", memberAvatarUrl);

        const memberBanner = safeString(displayedMember?.banner) ?? safeString(memberProfile?.banner)
            ?? safeString(member?.banner);
        const memberBannerPath = `${memberPath}/banners`;
        const memberBannerUrl = cdnUrl(memberBannerPath, memberBanner)
            ?? profileImageUrl(memberBannerPath, optional(() => memberProfile?.getBannerURL?.(bannerOptions)))
            ?? profileImageUrl(memberBannerPath, displayedBanner);
        add("Server Profile Banner", memberBannerUrl, 1024, 400);

        const memberDecoration = getDecorationData(displayedMember) ?? getDecorationData(memberProfile)
            ?? getDecorationData(member);
        const displayedDecoration = displayGuildId === guildId ? getDecorationData(serverDisplay) : null;
        const displayedDecorationUrl = getDecorationUrl(displayedDecoration);
        const memberDecorationUrl = getDecorationUrl(memberDecoration)
            ?? (displayedDecorationUrl !== mainDecorationUrl ? displayedDecorationUrl : null);
        add("Server Profile Avatar Decoration", memberDecorationUrl);
        return targets;
    }
