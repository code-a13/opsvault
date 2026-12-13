package com.opsvault.issue;

import com.opsvault.common.ResourceNotFoundException;
import com.opsvault.issue.IssueDto.*;
import com.opsvault.module.ModuleEntity;
import com.opsvault.module.ModuleService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class IssueService {

    private static final Set<String> VALID_COLORS =
            Set.of("default", "blue", "green", "amber", "rose", "slate");

    private final IssueRepository issueRepository;
    private final QueryRepository queryRepository;
    private final NoteRepository noteRepository;
    private final ModuleService moduleService;

    public IssueService(IssueRepository issueRepository,
                        QueryRepository queryRepository,
                        NoteRepository noteRepository,
                        ModuleService moduleService) {
        this.issueRepository = issueRepository;
        this.queryRepository = queryRepository;
        this.noteRepository = noteRepository;
        this.moduleService = moduleService;
    }

    @Transactional(readOnly = true)
    public List<IssueSummary> listByModule(Long moduleId) {
        moduleService.getEntityOrThrow(moduleId);
        return issueRepository.findByModuleIdOrderByIssueDateDescIdDesc(moduleId)
                .stream().map(this::toSummary).toList();
    }

    @Transactional(readOnly = true)
    public IssueDetail getDetail(Long issueId) {
        IssueEntity issue = getIssueOrThrow(issueId);
        List<QueryResponse> queries = queryRepository.findByIssueIdOrderByDisplayOrderAscIdAsc(issueId)
                .stream().map(this::toQueryResponse).toList();
        List<NoteResponse> notes = noteRepository.findByIssueIdOrderByPinnedDescDisplayOrderAscIdAsc(issueId)
                .stream().map(this::toNoteResponse).toList();
        return new IssueDetail(
                issue.getId(), issue.getModule().getId(), issue.getAccountName(),
                issue.getIssueName(), issue.getIssueDate(), issue.getCreatedAt(),
                issue.getUpdatedAt(), queries, notes
        );
    }

    @Transactional
    public IssueSummary createIssue(IssueRequest req) {
        ModuleEntity module = moduleService.getEntityOrThrow(req.moduleId());
        IssueEntity entity = new IssueEntity();
        entity.setModule(module);
        entity.setAccountName(req.accountName().trim());
        entity.setIssueName(req.issueName().trim());
        entity.setIssueDate(req.issueDate() != null ? req.issueDate() : LocalDate.now());
        return toSummary(issueRepository.save(entity));
    }

    @Transactional
    public IssueSummary updateIssue(Long id, IssueRequest req) {
        IssueEntity entity = getIssueOrThrow(id);
        ModuleEntity module = moduleService.getEntityOrThrow(req.moduleId());
        entity.setModule(module);
        entity.setAccountName(req.accountName().trim());
        entity.setIssueName(req.issueName().trim());
        if (req.issueDate() != null) {
            entity.setIssueDate(req.issueDate());
        }
        return toSummary(issueRepository.save(entity));
    }

    @Transactional
    public void deleteIssue(Long id) {
        IssueEntity entity = getIssueOrThrow(id);
        issueRepository.delete(entity);
    }

    // --- Queries ---

    @Transactional(readOnly = true)
    public List<QueryResponse> listQueriesByModule(Long moduleId) {
        moduleService.getEntityOrThrow(moduleId);
        return queryRepository.findByModuleIdOrderByUpdatedAtDescIdDesc(moduleId)
                .stream().map(this::toQueryResponse).toList();
    }

    @Transactional
    public QueryResponse createQuery(QueryRequest req) {
        ModuleEntity module = moduleService.getEntityOrThrow(req.moduleId());
        IssueEntity issue = null;
        if (req.issueId() != null) {
            issue = getIssueOrThrow(req.issueId());
            module = issue.getModule();
        }
        QueryEntity q = new QueryEntity();
        q.setModule(module);
        q.setIssue(issue);
        q.setTitle(req.title().trim());
        q.setSqlText(req.sqlText());
        q.setDisplayOrder(req.displayOrder() != null ? req.displayOrder() : 0);
        return toQueryResponse(queryRepository.save(q));
    }

    @Transactional
    public QueryResponse updateQuery(Long id, QueryRequest req) {
        QueryEntity q = queryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Query not found: " + id));
        q.setTitle(req.title().trim());
        q.setSqlText(req.sqlText());
        if (req.displayOrder() != null) {
            q.setDisplayOrder(req.displayOrder());
        }
        return toQueryResponse(queryRepository.save(q));
    }

    @Transactional
    public void deleteQuery(Long id) {
        if (!queryRepository.existsById(id)) {
            throw new ResourceNotFoundException("Query not found: " + id);
        }
        queryRepository.deleteById(id);
    }

    // --- Notes ---

    @Transactional
    public NoteResponse createNote(NoteRequest req) {
        ModuleEntity module = moduleService.getEntityOrThrow(req.moduleId());
        IssueEntity issue = null;
        int nextOrder = 0;
        if (req.issueId() != null) {
            issue = getIssueOrThrow(req.issueId());
            module = issue.getModule();
            nextOrder = noteRepository.findByIssueIdOrderByPinnedDescDisplayOrderAscIdAsc(issue.getId()).size();
        }
        NoteEntity n = new NoteEntity();
        n.setModule(module);
        n.setIssue(issue);
        n.setTitle(trimOrNull(req.title()));
        n.setContent(req.content().trim());
        n.setColor(normalizeColor(req.color()));
        n.setPinned(Boolean.TRUE.equals(req.pinned()));
        n.setDisplayOrder(req.displayOrder() != null ? req.displayOrder() : nextOrder);
        return toNoteResponse(noteRepository.save(n));
    }

    @Transactional
    public NoteResponse updateNote(Long id, NoteRequest req) {
        NoteEntity n = noteRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Note not found: " + id));
        if (req.title() != null) {
            n.setTitle(trimOrNull(req.title()));
        }
        n.setContent(req.content().trim());
        if (req.color() != null) {
            n.setColor(normalizeColor(req.color()));
        }
        if (req.pinned() != null) {
            n.setPinned(req.pinned());
        }
        if (req.displayOrder() != null) {
            n.setDisplayOrder(req.displayOrder());
        }
        return toNoteResponse(noteRepository.save(n));
    }

    @Transactional
    public void reorderNotes(NoteReorderRequest req) {
        getIssueOrThrow(req.issueId());
        List<NoteEntity> existing =
                noteRepository.findByIssueIdOrderByPinnedDescDisplayOrderAscIdAsc(req.issueId());
        Map<Long, NoteEntity> byId = existing.stream()
                .collect(Collectors.toMap(NoteEntity::getId, Function.identity()));

        int order = 0;
        for (Long noteId : req.noteIds()) {
            NoteEntity note = byId.get(noteId);
            if (note != null) {
                note.setDisplayOrder(order++);
            }
        }
        noteRepository.saveAll(existing);
    }

    @Transactional
    public void deleteNote(Long id) {
        if (!noteRepository.existsById(id)) {
            throw new ResourceNotFoundException("Note not found: " + id);
        }
        noteRepository.deleteById(id);
    }

    private String normalizeColor(String raw) {
        if (raw == null || raw.isBlank()) return "default";
        String val = raw.trim().toLowerCase();
        return VALID_COLORS.contains(val) ? val : "default";
    }

    private String trimOrNull(String val) {
        return (val == null || val.isBlank()) ? null : val.trim();
    }

    private IssueEntity getIssueOrThrow(Long id) {
        return issueRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Issue not found: " + id));
    }

    private IssueSummary toSummary(IssueEntity e) {
        return new IssueSummary(e.getId(), e.getModule().getId(), e.getAccountName(),
                e.getIssueName(), e.getIssueDate(), e.getCreatedAt(), e.getUpdatedAt());
    }

    private QueryResponse toQueryResponse(QueryEntity q) {
        return new QueryResponse(q.getId(), q.getModule().getId(),
                q.getIssue() != null ? q.getIssue().getId() : null,
                q.getTitle(), q.getSqlText(), q.getDisplayOrder(), q.getUpdatedAt());
    }

    private NoteResponse toNoteResponse(NoteEntity n) {
        return new NoteResponse(
                n.getId(), n.getModule().getId(),
                n.getIssue() != null ? n.getIssue().getId() : null,
                n.getTitle(), n.getContent(), n.getColor(), n.isPinned(),
                n.getDisplayOrder(), n.getCreatedAt(), n.getUpdatedAt()
        );
    }
}