package com.opsvault.module;

import com.opsvault.common.DuplicateResourceException;
import com.opsvault.common.ResourceNotFoundException;
import com.opsvault.module.ModuleDto.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ModuleService {

    private final ModuleRepository moduleRepository;

    public ModuleService(ModuleRepository moduleRepository) {
        this.moduleRepository = moduleRepository;
    }

    @Transactional(readOnly = true)
    public List<ModuleResponse> listAll() {
        return moduleRepository.findAllByOrderByNameAsc().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public ModuleResponse create(ModuleRequest req) {
        String name = req.name().trim();
        String slug = buildSlug(req.slug(), name);

        if (moduleRepository.existsByNameIgnoreCase(name)) {
            throw new DuplicateResourceException("Module name already exists: " + name);
        }
        if (moduleRepository.existsBySlugIgnoreCase(slug)) {
            throw new DuplicateResourceException("Module slug already exists: " + slug);
        }

        ModuleEntity entity = new ModuleEntity();
        entity.setName(name);
        entity.setSlug(slug);
        entity.setDescription(req.description());
        return toResponse(moduleRepository.save(entity));
    }

    @Transactional
    public ModuleResponse update(Long id, ModuleRequest req) {
        ModuleEntity entity = getEntityOrThrow(id);
        String name = req.name().trim();
        String slug = buildSlug(req.slug(), name);

        if (!entity.getName().equalsIgnoreCase(name) && moduleRepository.existsByNameIgnoreCase(name)) {
            throw new DuplicateResourceException("Module name already exists: " + name);
        }
        if (!entity.getSlug().equalsIgnoreCase(slug) && moduleRepository.existsBySlugIgnoreCase(slug)) {
            throw new DuplicateResourceException("Module slug already exists: " + slug);
        }

        entity.setName(name);
        entity.setSlug(slug);
        entity.setDescription(req.description());
        return toResponse(moduleRepository.save(entity));
    }

    @Transactional
    public void delete(Long id) {
        ModuleEntity entity = getEntityOrThrow(id);
        moduleRepository.delete(entity);
        moduleRepository.flush();
    }

    public ModuleEntity getEntityOrThrow(Long id) {
        return moduleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Module not found: " + id));
    }

    private String buildSlug(String customSlug, String name) {
        String base = (customSlug != null && !customSlug.isBlank()) ? customSlug : name;
        return base.trim().toLowerCase()
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-|-$", "");
    }

    private ModuleResponse toResponse(ModuleEntity e) {
        return new ModuleResponse(e.getId(), e.getName(), e.getSlug(), e.getDescription(), e.getCreatedAt());
    }
}