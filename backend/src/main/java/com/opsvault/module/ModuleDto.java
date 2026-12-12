package com.opsvault.module;

import jakarta.validation.constraints.NotBlank;
import java.time.LocalDateTime;

public class ModuleDto {

    public record ModuleRequest(
            @NotBlank(message = "Module name is required") String name,
            String slug,
            String description
    ) {}

    public record ModuleResponse(
            Long id,
            String name,
            String slug,
            String description,
            LocalDateTime createdAt
    ) {}
}